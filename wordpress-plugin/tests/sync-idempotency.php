<?php
/**
 * Issue 10 regression harness for the RepGet connector.
 *
 * There is no WordPress here, so the WordPress functions repget_sync uses are
 * modelled - and modelled on what CORE ACTUALLY DOES where that decides the
 * outcome, not on what would be convenient:
 *
 *  - wp_insert_post (wp-includes/post.php) inserts the posts row FIRST, in one
 *    statement that includes the guid if one was given, then fills an empty
 *    guid with the permalink, and only then writes meta_input with separate
 *    update_post_meta calls. A process can die between the row and the meta.
 *    `$GLOBALS['after_row']` is called at exactly that point.
 *  - add_option (wp-includes/option.php) checks get_option() and then runs
 *    INSERT ... ON DUPLICATE KEY UPDATE - so it is NOT an atomic
 *    create-if-absent. `$GLOBALS['between_check_and_insert']` lets a second
 *    request interleave there, as it can in production.
 *  - The options and posts tables sit behind a $wpdb stub that honours the
 *    unique option_name (INSERT IGNORE) and conditional UPDATE/DELETE, and an
 *    object cache in front of options, as get_option has.
 *  - UPDATE returns MySQL's affected-rows count: rows CHANGED, not matched.
 *    Writing the value a row already holds returns 0 (wpdb does not set
 *    CLIENT_FOUND_ROWS). Queries can be made to fail ($GLOBALS['db_fail']),
 *    returning false / null with $wpdb->last_error set, as wpdb does.
 *
 * What is being proved: whatever interleaving or interruption happens, an
 * article converges on ONE post, and a lock is only ever released or renewed
 * by its owner.
 */

define('ABSPATH', __DIR__);
define('MINUTE_IN_SECONDS', 60);

class ProcessDeath extends Exception {}

// ------------------------------------------------------------ the database ---
$GLOBALS['options_table'] = array();   // option_name => option_value (unique name)
$GLOBALS['opts_cache']    = array();   // the object cache in front of it
$GLOBALS['posts']   = array();          // ID => row (with 'guid')
$GLOBALS['meta']    = array();
$GLOBALS['next_id'] = 100;
$GLOBALS['insert_calls'] = 0;
$GLOBALS['update_calls'] = 0;
$GLOBALS['after_row'] = null;
$GLOBALS['before_row'] = null;
$GLOBALS['between_check_and_insert'] = null;
$GLOBALS['db_fail'] = null;
$GLOBALS['before_publish'] = null;
$GLOBALS['before_swap'] = null;
$GLOBALS['publish_calls'] = 0;

function get_option($k, $d = false) {
    if (array_key_exists($k, $GLOBALS['opts_cache'])) return $GLOBALS['opts_cache'][$k];
    if (array_key_exists($k, $GLOBALS['options_table'])) {
        $GLOBALS['opts_cache'][$k] = $GLOBALS['options_table'][$k];
        return $GLOBALS['options_table'][$k];
    }
    return $d;
}
function update_option($k, $v, $a = null) {
    $GLOBALS['options_table'][$k] = $v;
    $GLOBALS['opts_cache'][$k] = $v;
    return true;
}
/** WordPress's real shape: a check, then an upsert. Not atomic. */
function add_option($k, $v, $dep = '', $a = null) {
    if (get_option($k, false) !== false) return false;
    if (is_callable($GLOBALS['between_check_and_insert'])) {
        $hook = $GLOBALS['between_check_and_insert'];
        $GLOBALS['between_check_and_insert'] = null;
        $hook();
    }
    // INSERT ... ON DUPLICATE KEY UPDATE: overwrites a row written meanwhile.
    $GLOBALS['options_table'][$k] = $v;
    $GLOBALS['opts_cache'][$k] = $v;
    return true;
}
function delete_option($k) {
    unset($GLOBALS['options_table'][$k], $GLOBALS['opts_cache'][$k]);
    return true;
}
function wp_cache_delete($k, $g = '') { unset($GLOBALS['opts_cache'][$k]); }

class WP_Error {
    private $code; private $msg;
    public function __construct($code = '', $msg = '') { $this->code = $code; $this->msg = $msg; }
    public function get_error_code() { return $this->code; }
    public function get_error_message() { return $this->msg; }
}
function is_wp_error($t) { return $t instanceof WP_Error; }

function get_permalink($id) { return "https://site.test/?p={$id}"; }

/** Modelled on core: row (with guid) first, meta afterwards, separately. */
function wp_insert_post($data, $wp_error = false) {
    $GLOBALS['insert_calls']++;
    if (is_callable($GLOBALS['before_row'])) {
        $hook = $GLOBALS['before_row'];
        $GLOBALS['before_row'] = null;
        $hook();
    }
    $id = $GLOBALS['next_id']++;
    $row = $data;
    unset($row['meta_input']);
    $row['guid'] = isset($data['guid']) ? esc_url_raw($data['guid']) : '';
    $GLOBALS['posts'][$id] = $row;                                  // $wpdb->insert()
    if (is_callable($GLOBALS['after_row'])) {
        $hook = $GLOBALS['after_row'];
        $GLOBALS['after_row'] = null;
        $hook($id);                                                 // a process may die here
    }
    if ($GLOBALS['posts'][$id]['guid'] === '') {
        $GLOBALS['posts'][$id]['guid'] = get_permalink($id);         // only an EMPTY guid
    }
    if (!empty($data['meta_input'])) {
        foreach ($data['meta_input'] as $k => $v) update_post_meta($id, $k, $v);
    }
    return $id;
}
function wp_update_post($data, $wp_error = false) {
    $GLOBALS['update_calls']++;
    $id = (int) $data['ID'];
    $GLOBALS['posts'][$id] = array_merge($GLOBALS['posts'][$id], $data);
    return $id;
}
function wp_delete_post($id, $force = false) {
    unset($GLOBALS['posts'][$id], $GLOBALS['meta'][$id]);
    return true;
}
function update_post_meta($id, $k, $v) { $GLOBALS['meta'][$id][$k] = $v; return true; }
function get_post_meta($id, $k, $single = false) {
    return isset($GLOBALS['meta'][$id][$k]) ? $GLOBALS['meta'][$id][$k] : '';
}
/** What the post row holds, as core returns it; false for a post that does not exist. */
function get_post_status($id) {
    if (!isset($GLOBALS['posts'][$id])) return false;
    return isset($GLOBALS['posts'][$id]['post_status']) ? $GLOBALS['posts'][$id]['post_status'] : 'publish';
}
function get_posts($args) {
    $out = array();
    foreach ($GLOBALS['meta'] as $id => $m) {
        // No meta_value: every post carrying the key, as WP_Query does.
        if (isset($GLOBALS['posts'][$id]) && isset($m[$args['meta_key']]) && (!isset($args['meta_value']) || $m[$args['meta_key']] === $args['meta_value'])) {
            $out[] = $id;
        }
    }
    sort($out);
    if (isset($args['posts_per_page'])) {
        $out = array_slice($out, isset($args['offset']) ? $args['offset'] : 0, $args['posts_per_page']);
    }
    return $out;
}

class wpdb_stub {
    public $options = 'wp_options';
    public $posts = 'wp_posts';
    public $last_error = '';
    /** wpdb clears last_error at the start of every query. */
    private function begin($q) {
        $this->last_error = '';
        if (is_callable($GLOBALS['db_fail']) && ($GLOBALS['db_fail'])($q)) {
            $this->last_error = 'MySQL server has gone away';
            return false;
        }
        return true;
    }
    public function esc_like($t) { return addcslashes($t, '_%\\'); }
    public function get_col_charset($table, $column) { return 'utf8mb4'; }
    public function prepare($q, ...$args) {
        if (count($args) === 1 && is_array($args[0])) $args = $args[0]; // As wpdb: the values as one array.
        $i = 0;
        return preg_replace_callback('/%[sd]/', function ($m) use (&$i, $args) {
            $v = $args[$i++];
            return $m[0] === '%d' ? (string) (int) $v : "'" . str_replace("'", "''", (string) $v) . "'";
        }, $q);
    }
    private static function unquote($s) { return str_replace("''", "'", $s); }
    public function query($q) {
        if (!$this->begin($q)) return false;
        if (preg_match("/^INSERT IGNORE INTO wp_options \\(option_name, option_value, autoload\\) VALUES \\('((?:[^']|'')*)', '((?:[^']|'')*)', 'no'\\)$/", $q, $m)) {
            $name = self::unquote($m[1]);
            if (array_key_exists($name, $GLOBALS['options_table'])) return 0;
            $GLOBALS['options_table'][$name] = self::unquote($m[2]);
            return 1;
        }
        if (preg_match("/^UPDATE wp_options SET option_value = '((?:[^']|'')*)' WHERE option_name = '((?:[^']|'')*)' AND option_value = '((?:[^']|'')*)'$/", $q, $m)) {
            $name = self::unquote($m[2]);
            if (array_key_exists($name, $GLOBALS['options_table'])
                && (string) $GLOBALS['options_table'][$name] === self::unquote($m[3])) {
                $new = self::unquote($m[1]);
                // Matched but unchanged: MySQL reports 0 affected rows.
                if ((string) $GLOBALS['options_table'][$name] === $new) return 0;
                $GLOBALS['options_table'][$name] = $new;
                return 1;
            }
            return 0;
        }
        if (preg_match("/^DELETE FROM wp_options WHERE option_name = '((?:[^']|'')*)' AND option_value LIKE '((?:[^']|'')*)'$/", $q, $m)) {
            $name = self::unquote($m[1]);
            $prefix = stripcslashes(rtrim(self::unquote($m[2]), '%'));
            if (array_key_exists($name, $GLOBALS['options_table'])
                && strpos((string) $GLOBALS['options_table'][$name], $prefix) === 0) {
                unset($GLOBALS['options_table'][$name]);
                return 1;
            }
            return 0;
        }
        // The compare-and-swap: the row changes only if every guarded column is still what was checked.
        if (preg_match("/^UPDATE wp_posts SET (.+) WHERE ID = (\\d+) AND post_status = '([^']*)' AND post_date_gmt = '([^']*)' AND MD5\\(post_title\\) = '([0-9a-f]{32})' AND MD5\\(post_content\\) = '([0-9a-f]{32})' AND MD5\\(post_excerpt\\) = '([0-9a-f]{32})' AND MD5\\(post_name\\) = '([0-9a-f]{32})' AND MD5\\(post_password\\) = '([0-9a-f]{32})'$/s", $q, $m)) {
            preg_match_all("/`(\\w+)` = '((?:[^']|'')*)'/s", $m[1], $sets, PREG_SET_ORDER);
            $columns = array();
            foreach ($sets as $set) $columns[$set[1]] = self::unquote($set[2]);
            $id = (int) $m[2];
            $publishing = isset($columns['post_status']) && $columns['post_status'] === 'publish';
            // The instant before the database compares: a save reaching the row now loses this write.
            $slot = $publishing ? 'before_publish' : 'before_swap';
            if (is_callable($GLOBALS[$slot])) {
                $hook = $GLOBALS[$slot];
                $GLOBALS[$slot] = null;
                $hook($id);
            }
            $row = get_post($id);
            if (!$row || $row->post_status !== $m[3] || $row->post_date_gmt !== $m[4] || md5($row->post_title) !== $m[5] || md5($row->post_content) !== $m[6]
                || md5($row->post_excerpt) !== $m[7] || md5($row->post_name) !== $m[8] || md5($row->post_password) !== $m[9]) return 0;
            $GLOBALS['posts'][$id] = array_merge($GLOBALS['posts'][$id], $columns);
            $GLOBALS[$publishing ? 'publish_calls' : 'update_calls']++;
            return 1;
        }
        throw new Exception("unmodelled query: {$q}");
    }
    public function get_var($q) {
        if (!$this->begin($q)) return null;
        if (preg_match("/^SELECT option_value FROM wp_options WHERE option_name = '((?:[^']|'')*)' LIMIT 1$/", $q, $m)) {
            $name = self::unquote($m[1]);
            return array_key_exists($name, $GLOBALS['options_table']) ? $GLOBALS['options_table'][$name] : null;
        }
        throw new Exception("unmodelled get_var: {$q}");
    }
    public function get_col($q) {
        if (preg_match("/^SELECT ID FROM wp_posts WHERE guid = '((?:[^']|'')*)' AND post_type NOT IN/", $q, $m)) {
            $guid = self::unquote($m[1]);
            $ids = array();
            foreach ($GLOBALS['posts'] as $id => $row) {
                if ($row['guid'] === $guid) $ids[] = $id;
            }
            sort($ids);
            return $ids;
        }
        throw new Exception("unmodelled get_col: {$q}");
    }
}
$GLOBALS['wpdb'] = new wpdb_stub();
$wpdb = $GLOBALS['wpdb'];

// ------------------------------------------------------------- sanitisers ---
function sanitize_text_field($v) { return is_string($v) ? trim(strip_tags($v)) : ''; }
function wp_kses_post($v) { return $v; }
function sanitize_title($v) { return strtolower(preg_replace('/[^a-z0-9]+/i', '-', (string) $v)); }
function esc_html($v) { return htmlspecialchars((string) $v); }
function __($t, $d = null) { return $t; }
function _n($s, $p, $n, $d = null) { return $n === 1 ? $s : $p; }
function wp_json_encode($v) { return json_encode($v); }
function wp_generate_password($len = 12, $special = true, $extra = false) { return bin2hex(random_bytes(intdiv($len, 2))); }
/** Core runs guids through esc_url_raw: only allowed protocols survive. */
function esc_url_raw($v) { return preg_match('#^https?://#', (string) $v) ? (string) $v : ''; }

// --------------------------------------------------------- RepGet fixtures ---
$GLOBALS['queue'] = array();
$GLOBALS['ack_works'] = true;
$GLOBALS['ack_calls'] = 0;
$GLOBALS['ack_bodies'] = array();
$GLOBALS['http'] = array();

function repget_key() { return 'test-key'; }
function repget_post_type() { return 'post'; }
/** Stands in for the download: a failed one (image_fails) sets nothing, as the real one does. */
function repget_attach_image($post_id, $url, $alt) {
    $GLOBALS['images'][] = $post_id;
    if (!empty($GLOBALS['image_fails'])) return 0;
    $attachment = 1000 + crc32($url) % 100000;
    $GLOBALS['attachments'][$attachment] = 'https://site.test/wp-content/uploads/' . basename($url);
    update_post_meta($post_id, '_thumbnail_id', (string) $attachment);
    return $attachment;
}
function get_post_thumbnail_id($id) { return (int) get_post_meta($id, '_thumbnail_id', true); }
function wp_get_attachment_url($id) { return isset($GLOBALS['attachments'][$id]) ? $GLOBALS['attachments'][$id] : false; }
function wp_slash($v) { return $v; }
function delete_post_meta($id, $k) { unset($GLOBALS['meta'][$id][$k]); return true; }
function repget_own_attachment($url, $hint) { return 0; }
function repget_find_image($url) { return 0; }
function get_post($id) {
    if (!isset($GLOBALS['posts'][$id])) return null;
    return (object) array_merge(array(
        'ID' => $id, 'post_title' => '', 'post_excerpt' => '', 'post_content' => '', 'post_name' => '', 'post_password' => '',
        'post_status' => 'publish', 'post_type' => 'post', 'post_parent' => 0, 'post_date' => '2026-01-01 00:00:00', 'post_date_gmt' => '0000-00-00 00:00:00', 'post_modified' => '2026-01-01 00:00:00',
    ), $GLOBALS['posts'][$id]);
}
function clean_post_cache($id) {}
function current_time($type, $gmt = 0) { return gmdate('Y-m-d H:i:s'); }
function wp_unique_post_slug($slug, $id, $status, $type, $parent) { return $slug; }
function sanitize_post_field($field, $value, $id, $context) { return $value; }
function sanitize_post($post, $context = 'display') { return $post; }
function wp_encode_emoji($v) { return $v; }
function wp_transition_post_status($new, $old, $post) {}
function wp_after_insert_post($post, $update, $before) {}
function get_object_taxonomies($type) { return array(); }
function wp_revisions_enabled($post) { return true; }
function wp_get_post_revisions($id, $args = array()) { return array(); }
/** A revision of what was replaced, as core keeps it. */
function _wp_put_post_revision($post) { $GLOBALS['revisions'][] = $post->post_content; return 1; }
/** Modelled on core: another user's lock, younger than its window. */
function wp_check_post_lock($id) {
    $lock = explode(':', (string) get_post_meta($id, '_edit_lock', true));
    return count($lock) === 2 && (int) $lock[0] > time() - 150 ? (int) $lock[1] : false;
}

function repget_request($path, $args = array()) {
    if ($path === '/api/plugin/articles') {
        return array('articles' => array_values($GLOBALS['queue']));
    }
    if ($path === '/api/plugin/published') {
        $GLOBALS['ack_calls']++;
        if (!$GLOBALS['ack_works']) {
            return new WP_Error('http', 'could not reach RepGet');
        }
        $body = json_decode($args['body'], true);
        $GLOBALS['ack_bodies'][] = $body;
        if (isset($body['event'])) {
            if (!empty($GLOBALS['during_report'])) {
                $hook = $GLOBALS['during_report'];
                $GLOBALS['during_report'] = null;
                $hook();
            }
            return array('ok' => true, 'recorded' => empty($GLOBALS['status_unseen']) ? 'published' : 'not_confirmed');
        }
        unset($GLOBALS['queue'][$body['articleId']]);
        return array('ok' => true);
    }
    return array();
}

function add_action() {}
function remove_action() {}
function add_filter() {}
function apply_filters($hook, $value) { return $value; }
function do_action() {}
// No WPML on this stubbed site: nothing hooks its filters.
function has_filter() { return false; }
function has_action() { return false; }
function register_activation_hook() {}
function register_deactivation_hook() {}
function wp_clear_scheduled_hook($h) {}
function wp_next_scheduled($h) { return false; }
function wp_schedule_event() {}
function delete_transient($k) { return true; }
/** The clock is WordPress's: only what was asked for is recorded. */
function wp_schedule_single_event($at, $hook) { $GLOBALS['scheduled'][] = $hook; return true; }
function is_admin() { return false; }
function plugin_basename($f) { return 'repget-connector/repget-connector.php'; }
function admin_url($p = '') { return "https://site.test/wp-admin/{$p}"; }
function wp_unslash($v) { return $v; }
function current_user_can($c) { return true; }
function wp_send_json_error($d, $s = 200) {}
function wp_send_json_success($d) {}
function check_admin_referer($a) { return true; }
function wp_verify_nonce($n, $a) { return true; }
function wp_nonce_field($a) {}
function settings_errors() {}
function get_current_screen() { return null; }
function wp_safe_redirect($u) {}
function wp_remote_post($u, $a) { return array(); }
function wp_remote_get($u, $a) { return array(); }
function wp_remote_retrieve_body($r) { return ''; }
/** The real repget_request's transport: records what would be sent. */
function wp_remote_request($u, $a) { $GLOBALS['http'][] = array($u, $a); return array(); }
function wp_remote_retrieve_response_code($r) { return 200; }
function trailingslashit($s) { return rtrim($s, '/') . '/'; }
function untrailingslashit($s) { return rtrim($s, '/'); }
function home_url($p = '') { return 'https://site.test' . $p; }
function get_bloginfo($k) { return 'Test'; }
function sanitize_key($k) { return preg_replace('/[^a-z0-9_]/', '', strtolower($k)); }
function esc_attr($v) { return htmlspecialchars((string) $v); }
function esc_url($v) { return $v; }
function selected($a, $b) { return ''; }
function number_format_i18n($n) { return (string) $n; }
function get_post_types($a = array(), $o = 'names') { return array('post' => 'post'); }
function wp_count_posts($t) { return (object) array('publish' => 0); }

// ------------------------------------------------------------------- load ---
$src = file_get_contents($argv[1]);
$src = preg_replace('/^<\?php/', '', $src, 1);
$src = str_replace("if (!defined('ABSPATH')) {\n    exit;\n}", '', $src);
foreach (array('repget_key', 'repget_post_type', 'repget_attach_image', 'repget_own_attachment', 'repget_find_image', 'repget_request') as $fn) {
    $src = preg_replace('/\nfunction ' . $fn . '\(/', "\nfunction __unused_{$fn}(", $src, 1);
}
eval($src);

// ------------------------------------------------------------------ tests ---
$failures = 0;
function check($label, $cond, $detail = '') {
    global $failures;
    if ($cond) { echo "  ok    {$label}\n"; }
    else { echo "  FAIL  {$label} {$detail}\n"; $failures++; }
}
function reset_all() {
    $GLOBALS['options_table'] = array(); $GLOBALS['opts_cache'] = array();
    $GLOBALS['posts'] = array(); $GLOBALS['meta'] = array();
    $GLOBALS['next_id'] = 100; $GLOBALS['images'] = array(); $GLOBALS['image_fails'] = false; $GLOBALS['attachments'] = array();
    $GLOBALS['insert_calls'] = 0; $GLOBALS['update_calls'] = 0;
    $GLOBALS['ack_calls'] = 0; $GLOBALS['ack_works'] = true; $GLOBALS['ack_bodies'] = array(); $GLOBALS['http'] = array();
    $GLOBALS['queue'] = array();
    $GLOBALS['after_row'] = null; $GLOBALS['before_row'] = null;
    $GLOBALS['between_check_and_insert'] = null;
    $GLOBALS['db_fail'] = null;
    $GLOBALS['before_publish'] = null;
    $GLOBALS['publish_calls'] = 0;
}
function article($id, $title = 'Hello', $status = 'publish', $dispatch = null) {
    $a = array('id' => $id, 'title' => $title, 'html' => '<p>x</p>', 'status' => $status,
        'image' => array('url' => 'https://img.test/a.png', 'alt' => 'a'));
    if ($dispatch !== null) $a['dispatch'] = array('id' => $dispatch, 'revision' => 'r');
    return $a;
}
function dispatch_uuid($n) { return sprintf('00000000-0000-4000-8000-%012d', $n); }
function post_count() { return count($GLOBALS['posts']); }
/** A lock left behind by a process that died, and old enough to be stolen. */
function abandoned_lock($token = 'dead') {
    $GLOBALS['options_table'][REPGET_LOCK] = $token . '|' . (time() - REPGET_LOCK_TTL - 60);
}

echo "\nrepeated polls with a WORKING acknowledgement\n";
reset_all();
$GLOBALS['queue']['a1'] = article('a1');
repget_sync_locked(); repget_sync_locked(); repget_sync_locked();
check('one post only', post_count() === 1, '(got ' . post_count() . ')');
check('one insert', $GLOBALS['insert_calls'] === 1, '(got ' . $GLOBALS['insert_calls'] . ')');

echo "\nACKNOWLEDGEMENT FAILS - the original duplicate bug\n";
reset_all();
$GLOBALS['queue']['a1'] = article('a1');
$GLOBALS['ack_works'] = false;
repget_sync_locked(); repget_sync_locked(); repget_sync_locked();
check('still one post', post_count() === 1, '(got ' . post_count() . ')');
check('one insert, rest updates', $GLOBALS['insert_calls'] === 1, '(inserts=' . $GLOBALS['insert_calls'] . ')');
check('ack was parked for retry', count(repget_pending_acks()) === 1);
$GLOBALS['ack_works'] = true;
repget_sync_locked();
check('pending ack cleared on a later run', count(repget_pending_acks()) === 0);
check('article left the queue', !isset($GLOBALS['queue']['a1']));
check('still one post', post_count() === 1);

echo "\nPROCESS DIES BETWEEN THE POST ROW AND ITS META (realistic wp_insert_post)\n";
reset_all();
$GLOBALS['queue']['a1'] = article('a1');
$GLOBALS['after_row'] = function ($id) {
    // The lock is left held, as a killed process leaves it (no finally runs).
    $GLOBALS['dying_lock'] = $GLOBALS['options_table'][REPGET_LOCK];
    throw new ProcessDeath();
};
try { repget_sync_locked(); } catch (ProcessDeath $e) {
    $GLOBALS['options_table'][REPGET_LOCK] = $GLOBALS['dying_lock'];
}
$ids = array_keys($GLOBALS['posts']);
check('the row exists', count($ids) === 1);
check('...but its meta was never written (meta_input is not atomic)', get_post_meta($ids[0], REPGET_META_ARTICLE, true) === '');
check('...and its identity guid was, in the same INSERT', $GLOBALS['posts'][$ids[0]]['guid'] === repget_identity_guid('a1'));
check('the dead lock blocks until it expires', is_wp_error(repget_sync_locked()));
abandoned_lock(explode('|', $GLOBALS['dying_lock'])[0]);
$r = repget_sync_locked();
check('recovery ran', !is_wp_error($r), is_wp_error($r) ? '(' . $r->get_error_message() . ')' : '');
check('still ONE post after recovery', post_count() === 1, '(got ' . post_count() . ')');
check('recovered by updating the post, not inserting', $GLOBALS['insert_calls'] === 1);
check('meta repaired', get_post_meta($ids[0], REPGET_META_ARTICLE, true) === 'a1');
check('acknowledged', !isset($GLOBALS['queue']['a1']));

echo "\nDRAFT status is honoured, and kept on republish\n";
reset_all();
$GLOBALS['queue']['d1'] = article('d1', 'Draft one', 'draft');
repget_sync_locked();
$ids = array_keys($GLOBALS['posts']);
check('created as draft', $GLOBALS['posts'][$ids[0]]['post_status'] === 'draft');
$GLOBALS['queue']['d1'] = article('d1', 'Draft one edited', 'publish');
repget_sync_locked();
check('status not overwritten on update', $GLOBALS['posts'][$ids[0]]['post_status'] === 'draft');
check('content did update', $GLOBALS['posts'][$ids[0]]['post_title'] === 'Draft one edited');

echo "\nEDITED ARTICLE republishes into the same post, including an older post found by meta\n";
reset_all();
$GLOBALS['queue']['e1'] = article('e1', 'First');
repget_sync_locked();
$GLOBALS['queue']['e1'] = article('e1', 'Second');
repget_sync_locked();
check('one post', post_count() === 1);
check('updated in place', $GLOBALS['update_calls'] === 1, '(updates=' . $GLOBALS['update_calls'] . ')');
// A post made by 1.5.1 or earlier: meta only, permalink guid.
$GLOBALS['posts'][500] = array('post_title' => 'Old', 'guid' => get_permalink(500), 'post_status' => 'publish');
update_post_meta(500, REPGET_META_ARTICLE, 'old1');
$GLOBALS['queue']['old1'] = article('old1', 'Old, edited');
repget_sync_locked();
check('pre-1.5.2 post, no record of what it held: found, not duplicated, not overwritten (1.10.0)', $GLOBALS['posts'][500]['post_title'] === 'Old' && post_count() === 2);

echo "\nadd_option IS NOT A LOCK (why 1.5.2 does not use it)\n";
reset_all();
$GLOBALS['between_check_and_insert'] = function () { add_option('probe', 'B'); };
$first = add_option('probe', 'A');
check('two interleaved add_option calls BOTH report success', $first === true);
check('...and the second writer was silently overwritten', get_option('probe') === 'A');

echo "\nTHE LOCK is exclusive, owned, and only its owner releases it\n";
reset_all();
$a = repget_lock_acquire();
$b = repget_lock_acquire();
check('first caller takes it', is_string($a) && $a !== '');
check('second caller is refused', $b === null);
repget_lock_release('not-the-owner');
check('a non-owner cannot release it', repget_lock_read() !== null);
repget_lock_release($a);
check('the owner can', repget_lock_read() === null);

echo "\nCONCURRENT SYNC during an insert is refused\n";
reset_all();
$GLOBALS['queue']['c1'] = article('c1');
$GLOBALS['after_row'] = function ($id) { $GLOBALS['inner'] = repget_sync_locked(); };
repget_sync_locked();
check('the overlapping sync was refused as busy', is_wp_error($GLOBALS['inner']) && $GLOBALS['inner']->get_error_code() === 'repget_busy');
check('one post', post_count() === 1);

echo "\nA STALLED WORKER outlives its lease: it stops, and cannot free the new owner's lock\n";
reset_all();
$GLOBALS['queue']['z1'] = article('z1');
$GLOBALS['queue']['z2'] = article('z2');
$stale = repget_lock_acquire();
// It stalls past the TTL; another entry point steals the lock and does the work.
$GLOBALS['options_table'][REPGET_LOCK] = $stale . '|' . (time() - REPGET_LOCK_TTL - 1);
$fresh = repget_lock_acquire();
check('the lock was taken over', is_string($fresh) && $fresh !== $stale);
$zombie = repget_sync($stale);
check('the stalled worker stopped before writing', is_wp_error($zombie) && $zombie->get_error_code() === 'repget_lock_lost');
check('...and wrote nothing', post_count() === 0);
repget_lock_release($stale);
check('its release did not remove the new owner\'s lock', strpos((string) repget_lock_read(), $fresh . '|') === 0);
repget_sync($fresh);
repget_lock_release($fresh);
check('the new owner did the work', post_count() === 2);

echo "\nA STALLED WORKER inserts just after the new owner did: converges on one post\n";
reset_all();
$GLOBALS['queue']['r1'] = article('r1');
$GLOBALS['before_row'] = function () {
    // The stalled worker renewed, then stalled right before its INSERT. The
    // lease runs out, another worker takes over and creates the post.
    list($token) = repget_lock_parse(repget_lock_read());
    $GLOBALS['options_table'][REPGET_LOCK] = $token . '|' . (time() - REPGET_LOCK_TTL - 1);
    $GLOBALS['other'] = repget_sync_locked();
};
$GLOBALS['ack_works'] = false; // keep r1 in the queue for the other worker
repget_sync_locked();
check('the other worker ran', !is_wp_error($GLOBALS['other']));
check('two inserts happened...', $GLOBALS['insert_calls'] === 2);
check('...but ONE post remains', post_count() === 1, '(got ' . post_count() . ')');
$ids = array_keys($GLOBALS['posts']);
check('the oldest was kept', $ids[0] === 100);
check('its image was attached once', count($GLOBALS['images']) === 1);

echo "\nRENEWING within the same second keeps the lock (MySQL reports 0 changed rows)\n";
reset_all();
$t = repget_lock_acquire();
$renewals = array(repget_lock_renew($t), repget_lock_renew($t), repget_lock_renew($t));
check('three same-second renewals all say owned', $renewals === array('owned', 'owned', 'owned'), '(' . json_encode($renewals) . ')');
// The unchanged-value UPDATE itself, with the lock one second old.
list(, $taken) = repget_lock_parse(repget_lock_read());
$GLOBALS['options_table'][REPGET_LOCK] = $t . '|' . ($taken - 1);
check('a renewal that does change the value is owned', repget_lock_renew($t) === 'owned');
check('...and moved the timestamp on', repget_lock_parse(repget_lock_read())[1] >= $taken);
repget_lock_release($t);

echo "\nSEVERAL POSTS in one fast sync (the review's zero-posts case)\n";
reset_all();
foreach (array('f1', 'f2', 'f3', 'f4', 'f5') as $id) $GLOBALS['queue'][$id] = article($id);
$r = repget_sync_locked();
check('the sync was not stopped as lock-lost', !is_wp_error($r), is_wp_error($r) ? '(' . $r->get_error_code() . ')' : '');
check('five posts created', post_count() === 5, '(got ' . post_count() . ')');
check('all five acknowledged', count($GLOBALS['queue']) === 0);
check('lock released', repget_lock_read() === null);

echo "\nOWNERSHIP TAKEN OVER is lost, not owned\n";
reset_all();
$old = repget_lock_acquire();
$GLOBALS['options_table'][REPGET_LOCK] = $old . '|' . (time() - REPGET_LOCK_TTL - 1);
$new = repget_lock_acquire();
check('the stale holder learns it lost', repget_lock_renew($old) === 'lost');
check('the new holder still owns it', repget_lock_renew($new) === 'owned');
repget_lock_release($old);
check('the stale holder cannot release it', strpos((string) repget_lock_read(), $new . '|') === 0);
repget_lock_release($new);
check('nor renew a lock nobody holds', repget_lock_renew($new) === 'lost');

echo "\nA DATABASE ERROR is neither ownership nor a takeover\n";
reset_all();
$t = repget_lock_acquire();
$GLOBALS['options_table'][REPGET_LOCK] = $t . '|' . (time() - 1);
$GLOBALS['db_fail'] = function ($q) { return strpos($q, 'UPDATE wp_options') === 0; };
check('a failed UPDATE reports error', repget_lock_renew($t) === 'error');
$GLOBALS['db_fail'] = function ($q) { return strpos($q, 'SELECT option_value') === 0; };
check('a failed read reports error', repget_lock_renew($t) === 'error');
$GLOBALS['db_fail'] = null;
check('ownership is intact afterwards', repget_lock_renew($t) === 'owned');
repget_lock_release($t);

reset_all();
$GLOBALS['queue']['e1'] = article('e1');
$GLOBALS['db_fail'] = function ($q) { return strpos($q, 'SELECT option_value') === 0; };
$r = repget_sync_locked();
$GLOBALS['db_fail'] = null;
check('a sync that cannot confirm its lock stops', is_wp_error($r) && $r->get_error_code() === 'repget_lock_error', is_wp_error($r) ? '(' . $r->get_error_code() . ')' : '(not an error)');
check('...without writing a post', post_count() === 0);

echo "\nPROTOCOL v2 (1.6.0): the plugin announces itself and echoes the hand-over it answers\n";
reset_all();
__unused_repget_request('/api/plugin/articles', array('method' => 'GET'));
$sent_headers = $GLOBALS['http'][0][1]['headers'];
check('X-RepGet-Plugin-Version is sent', isset($sent_headers['X-RepGet-Plugin-Version']) && $sent_headers['X-RepGet-Plugin-Version'] === REPGET_VERSION);
// At least 1.6.0: RepGet gives protocol v2 to 1.6.0 and later (lib/plugin/protocol.ts).
check('...and the version is 1.6.0 or later', version_compare(REPGET_VERSION, '1.6.0', '>='));
$GLOBALS['queue']['v1'] = article('v1', 'Hello', 'publish', dispatch_uuid(1));
repget_sync_locked();
check('the report names the dispatch', isset($GLOBALS['ack_bodies'][0]['dispatchId']) && $GLOBALS['ack_bodies'][0]['dispatchId'] === dispatch_uuid(1));
check('...and the status WordPress stored', $GLOBALS['ack_bodies'][0]['status'] === 'publish');

echo "\nTWO HAND-OVERS of one article, reports failing: both are kept, each with its own dispatch\n";
reset_all();
$GLOBALS['ack_works'] = false;
$GLOBALS['queue']['t1'] = article('t1', 'Revision A', 'publish', dispatch_uuid(10));
repget_sync_locked();
$GLOBALS['queue']['t1'] = article('t1', 'Revision B', 'publish', dispatch_uuid(11));
repget_sync_locked();
$parked = repget_pending_acks();
check('two reports parked (1.5.x kept only the last)', count($parked) === 2, '(got ' . count($parked) . ')');
$GLOBALS['ack_works'] = true;
$GLOBALS['queue'] = array();
repget_sync_locked();
$ids = array_map(function ($b) { return isset($b['dispatchId']) ? $b['dispatchId'] : null; }, $GLOBALS['ack_bodies']);
$flushed = array_slice($ids, -2);
sort($flushed);
check('both flushed with their own dispatch ids', $flushed === array(dispatch_uuid(10), dispatch_uuid(11)), json_encode($ids));
check('queue empty afterwards', count(repget_pending_acks()) === 0);
check('one post', post_count() === 1);

echo "\nA REPORT PARKED BY 1.5.x (keyed by article) is still delivered, without a dispatch\n";
reset_all();
$GLOBALS['posts'][300] = array('post_title' => 'Old', 'guid' => get_permalink(300), 'post_status' => 'publish');
update_option(REPGET_OPTION_PENDING_ACK, array('legacy1' => array('post_id' => 300, 'url' => get_permalink(300), 'status' => 'publish')));
repget_sync_locked();
check('reported', count($GLOBALS['ack_bodies']) === 1 && $GLOBALS['ack_bodies'][0]['articleId'] === 'legacy1');
check('...with no dispatch id', !isset($GLOBALS['ack_bodies'][0]['dispatchId']));
check('...and cleared', count(repget_pending_acks()) === 0);

echo "\nACTUAL STATUS: an update of a post the customer keeps as a draft reports 'draft'\n";
reset_all();
$GLOBALS['queue']['s1'] = article('s1', 'One', 'draft', dispatch_uuid(20));
repget_sync_locked();
$GLOBALS['queue']['s1'] = article('s1', 'One, edited', 'publish', dispatch_uuid(21));
repget_sync_locked();
$last = end($GLOBALS['ack_bodies']);
check('requested publish, WordPress kept draft: reported draft', $last['status'] === 'draft' && $last['dispatchId'] === dispatch_uuid(21), json_encode($last));

echo "\nA PUBLISH PRESS ON A DRAFT (1.10.0)\n";
function pressed($id, $n, $revision = 'r', $delivered = true) {
    $a = article($id, 'One', 'publish', dispatch_uuid($n));
    $a['dispatch']['revision'] = $revision;
    $a['existingDraft'] = array('delivered' => $delivered);
    return $a;
}
function held_draft($id, $n) {
    $GLOBALS['queue'][$id] = article($id, 'One', 'draft', dispatch_uuid($n));
    repget_sync_locked();
    return repget_find_post($id);
}
$hand = function ($item) {
    $GLOBALS['queue'][$item['id']] = $item;
    repget_sync_locked();
    return end($GLOBALS['ack_bodies']);
};
function send_handover($id, $n) {
    $a = article($id, 'One', 'publish', dispatch_uuid($n));
    $a['dispatch']['revision'] = 'r';
    $GLOBALS['queue'][$id] = $a;
    repget_sync_locked();
    return repget_find_post($id);
}

reset_all();
$post = held_draft('d1', 30);
$updates = $GLOBALS['update_calls'];
$last = $hand(pressed('d1', 31));
check('unchanged: live, by a status change alone', get_post_status($post) === 'publish' && $GLOBALS['publish_calls'] === 1 && $GLOBALS['update_calls'] === $updates, json_encode($last));
check('unchanged: reported live, on this hand-over', $last['status'] === 'publish' && $last['dispatchId'] === dispatch_uuid(31) && !isset($last['outcome']));
check('unchanged: one post, none inserted', post_count() === 1 && $GLOBALS['insert_calls'] === 1);
$last = $hand(pressed('d1', 32));
check('replayed: nothing more, reported as it stands', $GLOBALS['publish_calls'] === 1 && post_count() === 1 && $last['status'] === 'publish' && !isset($last['outcome']), json_encode($last));

reset_all();
$post = held_draft('d2', 33);
$GLOBALS['ack_works'] = false;
$GLOBALS['queue']['d2'] = pressed('d2', 34);
repget_sync_locked();
check('report lost: live, and the report parked', get_post_status($post) === 'publish' && count(repget_pending_acks()) === 1);
$GLOBALS['ack_works'] = true;
$last = $hand(pressed('d2', 35));
check('report lost: delivered on the next check, one post, published once', count(repget_pending_acks()) === 0 && post_count() === 1 && $GLOBALS['publish_calls'] === 1 && $GLOBALS['ack_bodies'][1]['dispatchId'] === dispatch_uuid(34), json_encode($GLOBALS['ack_bodies']));

reset_all();
$post = held_draft('d3', 36);
$GLOBALS['posts'][$post]['post_content'] = '<p>An editor wrote this.</p>';
$updates = $GLOBALS['update_calls'];
$last = $hand(pressed('d3', 37));
check('edited: refused, unpublished, not written to', $last['outcome'] === 'draft_changed' && $last['url'] === null && get_post_status($post) === 'draft' && $GLOBALS['update_calls'] === $updates && $GLOBALS['posts'][$post]['post_content'] === '<p>An editor wrote this.</p>', json_encode($last));
check('edited: nothing parked', count(repget_pending_acks()) === 0);

reset_all();
$post = held_draft('d4', 38);
$last = $hand(pressed('d4', 39, 'r2'));
check('newer revision, unchanged: written to the same post, then live', $GLOBALS['update_calls'] === 1 && $GLOBALS['publish_calls'] === 1 && post_count() === 1 && $last['status'] === 'publish' && get_post_meta($post, REPGET_META_WRITTEN, true)['revision'] === 'r2', json_encode($last));

reset_all();
$post = held_draft('d5', 40);
$GLOBALS['before_publish'] = function ($id) { $GLOBALS['posts'][$id]['post_content'] = '<p>Saved this very moment.</p>'; };
$last = $hand(pressed('d5', 41));
check('an edit landing at the moment of publishing: refused, and it stands', $last['outcome'] === 'draft_changed' && $GLOBALS['publish_calls'] === 0 && get_post_status($post) === 'draft' && $GLOBALS['posts'][$post]['post_content'] === '<p>Saved this very moment.</p>', json_encode($last));

reset_all();
$post = held_draft('d6', 42);
$GLOBALS['db_fail'] = function ($q) { return strpos($q, 'UPDATE wp_posts') === 0; };
$last = $hand(pressed('d6', 43));
$GLOBALS['db_fail'] = null;
check('the database refuses: a failure RepGet can retry, not a refusal', !empty($last['error']) && !isset($last['outcome']) && get_post_status($post) === 'draft' && $GLOBALS['publish_calls'] === 0, json_encode($last));

reset_all();
$post = held_draft('d7', 44);
$GLOBALS['posts'][$post]['post_status'] = 'trash';
$last = $hand(pressed('d7', 45));
check('trashed: reported, left there, nothing made', $last['outcome'] === 'post_trashed' && get_post_status($post) === 'trash' && post_count() === 1 && $GLOBALS['insert_calls'] === 1, json_encode($last));

reset_all();
$post = held_draft('d8', 46);
wp_delete_post($post, true);
$last = $hand(pressed('d8', 47));
check('deleted: reported, nothing made', $last['outcome'] === 'post_deleted' && post_count() === 0 && $GLOBALS['insert_calls'] === 1, json_encode($last));

reset_all();
$post = held_draft('d9', 48);
$GLOBALS['posts'][$post]['post_status'] = 'publish';
$GLOBALS['posts'][$post]['post_content'] = '<p>Published here, with an edit.</p>';
$updates = $GLOBALS['update_calls'];
$last = $hand(pressed('d9', 49, 'r2'));
check('published in WordPress: recorded as it is, not overwritten', $last['status'] === 'publish' && $last['outcome'] === 'published_in_wordpress' && $last['url'] === get_permalink($post) && $GLOBALS['update_calls'] === $updates && $GLOBALS['posts'][$post]['post_content'] === '<p>Published here, with an edit.</p>', json_encode($last));

reset_all();
$post = held_draft('d10', 50);
delete_post_meta($post, REPGET_META_WRITTEN);
$GLOBALS['posts'][$post]['post_content'] = '<p>Not what RepGet sends.</p>';
$last = $hand(pressed('d10', 51));
check('no record, and not what RepGet sends: cannot be confirmed', $last['outcome'] === 'draft_unverified' && get_post_status($post) === 'draft', json_encode($last));

reset_all();
$last = $hand(pressed('d11', 52, 'r', false));
check('a press on an article never delivered creates its one post', post_count() === 1 && $GLOBALS['insert_calls'] === 1 && $last['status'] === 'publish' && !isset($last['outcome']), json_encode($last));

echo "\nWRITING OVER A POST (1.10.0)\n";
function live_update($id, $n, $revision) {
    $a = article($id, 'Newer', 'publish', dispatch_uuid($n));
    $a['dispatch']['revision'] = $revision;
    $a['existingPost'] = array('delivered' => true);
    return $a;
}
function handed($id, $n, $revision, $title = 'One', $status = 'publish') {
    $a = article($id, $title, $status, dispatch_uuid($n));
    $a['dispatch']['revision'] = $revision;
    return $a;
}

reset_all();
$post = send_handover('w1', 60);
$updates = $GLOBALS['update_calls'];
$GLOBALS['revisions'] = array();
$last = $hand(live_update('w1', 61, 'r2'));
check('a press on a live post, unchanged: written to the same post', $GLOBALS['update_calls'] === $updates + 1 && $GLOBALS['posts'][$post]['post_title'] === 'Newer' && post_count() === 1 && $last['status'] === 'publish' && !isset($last['outcome']), json_encode($last));
check('...keeping what it replaced as a revision', $GLOBALS['revisions'] === array('<p>x</p>'), json_encode($GLOBALS['revisions']));
check('...on record as that revision', get_post_meta($post, REPGET_META_WRITTEN, true)['revision'] === 'r2');
$updates = $GLOBALS['update_calls'];
$last = $hand(live_update('w1', 62, 'r2'));
check('the same revision again, its report lost: nothing written, reported live', $GLOBALS['update_calls'] === $updates && post_count() === 1 && $last['status'] === 'publish' && !isset($last['outcome']), json_encode($last));

reset_all();
$post = send_handover('w2', 63);
$GLOBALS['posts'][$post]['post_content'] = '<p>An editor wrote this.</p>';
$updates = $GLOBALS['update_calls'];
$last = $hand(live_update('w2', 64, 'r2'));
check('a press on a live post edited in WordPress: refused, not written', $last['outcome'] === 'post_changed' && $last['url'] === null && $GLOBALS['update_calls'] === $updates && $GLOBALS['posts'][$post]['post_content'] === '<p>An editor wrote this.</p>', json_encode($last));
check('...and not parked to be retried', count(repget_pending_acks()) === 0);
$last = $hand(live_update('w2', 65, 'r'));
check('the revision already written, edited since: reported as somebody\'s, not written', $last['outcome'] === 'published_in_wordpress' && $last['url'] === get_permalink($post) && $GLOBALS['update_calls'] === $updates, json_encode($last));

reset_all();
$post = send_handover('w3', 66);
$GLOBALS['before_swap'] = function ($id) { $GLOBALS['posts'][$id]['post_title'] = 'Saved this very moment'; };
$updates = $GLOBALS['update_calls'];
$last = $hand(live_update('w3', 67, 'r2'));
check('a save landing at the moment of the write: refused, and it stands', $last['outcome'] === 'post_changed' && $GLOBALS['update_calls'] === $updates && $GLOBALS['posts'][$post]['post_title'] === 'Saved this very moment', json_encode($last));

reset_all();
$post = send_handover('w4', 68);
delete_post_meta($post, REPGET_META_WRITTEN);
$updates = $GLOBALS['update_calls'];
$last = $hand(live_update('w4', 69, 'r2'));
check('a live post with no record, and not what RepGet sends: refused', $last['outcome'] === 'post_unverified' && $GLOBALS['update_calls'] === $updates && $GLOBALS['posts'][$post]['post_title'] === 'One', json_encode($last));

reset_all();
$post = send_handover('w5', 70);
update_post_meta($post, '_edit_lock', time() . ':7');
$updates = $GLOBALS['update_calls'];
$last = $hand(live_update('w5', 71, 'r2'));
check('somebody has it open in WordPress: refused as that', $last['outcome'] === 'post_locked' && $GLOBALS['update_calls'] === $updates, json_encode($last));
update_post_meta($post, '_edit_lock', (time() - 200) . ':7');
$last = $hand(live_update('w5', 72, 'r2'));
check('...a lock gone stale is no lock', !isset($last['outcome']) && $GLOBALS['posts'][$post]['post_title'] === 'Newer', json_encode($last));

reset_all();
$post = held_draft('w6', 73);
update_post_meta($post, '_edit_lock', time() . ':7');
$last = $hand(pressed('w6', 74));
check('a draft somebody has open: not published, refused as that', $last['outcome'] === 'post_locked' && get_post_status($post) === 'draft' && $GLOBALS['publish_calls'] === 0, json_encode($last));

reset_all();
$post = held_draft('w7', 75);
$GLOBALS['before_swap'] = function ($id) { $GLOBALS['posts'][$id]['post_excerpt'] = 'Saved this very moment'; };
$updates = $GLOBALS['update_calls'];
$last = $hand(pressed('w7', 76, 'r2'));
check('a draft saved at the moment a newer revision is written: refused, and it stands', $last['outcome'] === 'draft_changed' && $GLOBALS['update_calls'] === $updates && $GLOBALS['publish_calls'] === 0 && $GLOBALS['posts'][$post]['post_excerpt'] === 'Saved this very moment', json_encode($last));

reset_all();
$post = send_handover('w8', 77);
$GLOBALS['posts'][$post]['post_status'] = 'trash';
$last = $hand(live_update('w8', 78, 'r2'));
check('a live post moved to the trash: refused, left there', $last['outcome'] === 'update_trashed' && get_post_status($post) === 'trash', json_encode($last));
wp_delete_post($post, true);
$inserts = $GLOBALS['insert_calls'];
$last = $hand(live_update('w8', 79, 'r2'));
check('deleted: refused, and no new post', $last['outcome'] === 'update_deleted' && post_count() === 0 && $GLOBALS['insert_calls'] === $inserts, json_encode($last));

echo "\nA HAND-OVER NOBODY PRESSED, AFTER A LOST REPORT\n";
reset_all();
$post = send_handover('h1', 80);
$updates = $GLOBALS['update_calls'];
$last = $hand(handed('h1', 81, 'r'));
check('the same revision: nothing written, reported, one post', $GLOBALS['update_calls'] === $updates && post_count() === 1 && $last['status'] === 'publish' && !isset($last['outcome']), json_encode($last));
$last = $hand(handed('h1', 82, 'r2', 'Newer'));
check('a newer revision, unchanged: written to the same post', $GLOBALS['update_calls'] === $updates + 1 && $GLOBALS['posts'][$post]['post_title'] === 'Newer' && post_count() === 1, json_encode($last));

reset_all();
$post = send_handover('h2', 83);
$GLOBALS['posts'][$post]['post_content'] = '<p>An editor wrote this.</p>';
$updates = $GLOBALS['update_calls'];
$last = $hand(handed('h2', 84, 'r2', 'Newer'));
check('edited: not written, and reported as somebody\'s so it is not offered again', $last['outcome'] === 'published_in_wordpress' && $last['status'] === 'publish' && $GLOBALS['update_calls'] === $updates && $GLOBALS['posts'][$post]['post_content'] === '<p>An editor wrote this.</p>', json_encode($last));

reset_all();
$post = send_handover('h3', 85);
delete_post_meta($post, REPGET_META_WRITTEN);
$updates = $GLOBALS['update_calls'];
$last = $hand(handed('h3', 86, 'r'));
check('no record, and it holds what RepGet sends: nothing written, on record from now', $GLOBALS['update_calls'] === $updates && !isset($last['outcome']) && get_post_meta($post, REPGET_META_WRITTEN, true)['revision'] === 'r', json_encode($last));

reset_all();
$post = send_handover('h4', 87);
delete_post_meta($post, REPGET_META_WRITTEN);
$updates = $GLOBALS['update_calls'];
$last = $hand(handed('h4', 88, 'r2', 'Newer'));
check('no record, and not what RepGet sends: not written, not refused', $last['outcome'] === 'published_in_wordpress' && $GLOBALS['update_calls'] === $updates && $GLOBALS['posts'][$post]['post_title'] === 'One', json_encode($last));

echo "\nA MALFORMED dispatch id is not echoed\n";
reset_all();
$GLOBALS['queue']['m1'] = article('m1', 'Hello', 'publish', "x'; DROP");
repget_sync_locked();
check('reported without a dispatch id', !isset($GLOBALS['ack_bodies'][0]['dispatchId']));

echo "\nRANK MATH (1.10.0): social fields follow the article and its featured image\n";
function social_article($id, $title, $excerpt, $image) {
    $a = article($id, $title);
    $a['excerpt'] = $excerpt;
    $a['image'] = $image === null ? null : array('url' => $image, 'alt' => 'alt');
    return $a;
}
function send_article($a) {
    $GLOBALS['queue'][$a['id']] = $a;
    repget_sync_locked();
    return repget_find_post($a['id']);
}
function m($post, $key) { return get_post_meta($post, $key, true); }
function social_keys($post) {
    return array_values(array_filter(array_keys(isset($GLOBALS['meta'][$post]) ? $GLOBALS['meta'][$post] : array()), function ($k) { return strpos($k, 'rank_math_') === 0; }));
}

reset_all();
$p = send_article(social_article('s0', 'Title', 'Desc', 'https://store.test/a.jpg'));
check('without Rank Math nothing of Rank Math is written', social_keys($p) === array() && m($p, REPGET_META_SOCIAL) === '');
check('...and the featured image is still set', get_post_thumbnail_id($p) > 0);

define('RANK_MATH_VERSION', '1.0.281');

reset_all();
$p = send_article(social_article('s1', 'Rainy Wedding', 'Worried about rain?', 'https://store.test/a.jpg'));
$first = get_post_thumbnail_id($p);
check('create: Facebook and Twitter titles', m($p, 'rank_math_facebook_title') === 'Rainy Wedding' && m($p, 'rank_math_twitter_title') === 'Rainy Wedding');
check('create: Facebook and Twitter descriptions', m($p, 'rank_math_facebook_description') === 'Worried about rain?' && m($p, 'rank_math_twitter_description') === 'Worried about rain?');
check('create: both image ids ARE the featured image', $first > 0 && m($p, 'rank_math_facebook_image_id') === (string) $first && m($p, 'rank_math_twitter_image_id') === (string) $first);
check('create: both addresses are that attachment\'s, never RepGet\'s', m($p, 'rank_math_facebook_image') === wp_get_attachment_url($first) && m($p, 'rank_math_twitter_image') === wp_get_attachment_url($first));
check('create: Twitter uses its own fields', m($p, 'rank_math_twitter_use_facebook') === 'off');
check('only the expected keys are written', count(social_keys($p)) === 9, implode(',', social_keys($p)));

$image_count = count($GLOBALS['images']);
$marker = m($p, REPGET_META_SOCIAL);
send_article(social_article('s1', 'Rainy Wedding', 'Worried about rain?', 'https://store.test/a.jpg'));
check('retried hand-over: the picture is not fetched again', count($GLOBALS['images']) === $image_count);
check('retried hand-over: nothing changes', m($p, REPGET_META_SOCIAL) === $marker && get_post_thumbnail_id($p) === $first);

send_article(social_article('s1', 'New Title', 'New words', 'https://store.test/a.jpg'));
check('update: new title and description reach both networks', m($p, 'rank_math_facebook_title') === 'New Title' && m($p, 'rank_math_twitter_title') === 'New Title' && m($p, 'rank_math_twitter_description') === 'New words');

send_article(social_article('s1', 'New Title', 'New words', 'https://store.test/b.jpg'));
$second = get_post_thumbnail_id($p);
check('changed picture: a new featured image', $second > 0 && $second !== $first);
check('changed picture: the social images move with it', m($p, 'rank_math_facebook_image_id') === (string) $second && m($p, 'rank_math_twitter_image_id') === (string) $second && m($p, 'rank_math_twitter_image') === wp_get_attachment_url($second));

echo "\nRANK MATH: a site owner's edit is kept\n";
reset_all();
$p = send_article(social_article('s2', 'T1', 'D1', 'https://store.test/a.jpg'));
update_post_meta($p, 'rank_math_facebook_title', 'My own Facebook title');
update_post_meta($p, 'rank_math_twitter_description', 'My own Twitter words');
delete_post_meta($p, 'rank_math_twitter_title');
send_article(social_article('s2', 'T2', 'D2', 'https://store.test/a.jpg'));
check('an edited title stays', m($p, 'rank_math_facebook_title') === 'My own Facebook title');
check('an edited description stays', m($p, 'rank_math_twitter_description') === 'My own Twitter words');
check('a field emptied by hand stays empty', m($p, 'rank_math_twitter_title') === '');
check('the fields not edited still follow the article', m($p, 'rank_math_facebook_description') === 'D2');

reset_all();
$p = send_article(social_article('s3', 'T1', 'D1', 'https://store.test/a.jpg'));
$first = get_post_thumbnail_id($p);
update_post_meta($p, 'rank_math_facebook_image', 'https://site.test/mine.jpg');
update_post_meta($p, 'rank_math_facebook_image_id', '77');
send_article(social_article('s3', 'T1', 'D1', 'https://store.test/b.jpg'));
$second = get_post_thumbnail_id($p);
check('a Facebook image chosen by hand survives a changed picture', m($p, 'rank_math_facebook_image_id') === '77' && m($p, 'rank_math_facebook_image') === 'https://site.test/mine.jpg');
check('...while Twitter, not edited, moves to the new featured image', $second !== $first && m($p, 'rank_math_twitter_image_id') === (string) $second);

reset_all();
$p = send_article(social_article('s4', 'T1', 'D1', 'https://store.test/a.jpg'));
update_post_meta($p, 'rank_math_facebook_title', 'T1 &amp; more');
update_post_meta($p, REPGET_META_SOCIAL, array('facebook_title' => array('rank_math_facebook_title' => 'T1 & more')) + m($p, REPGET_META_SOCIAL));
send_article(social_article('s4', 'T2', 'D1', 'https://store.test/a.jpg'));
check('the same words stored with an entity are not an edit', m($p, 'rank_math_facebook_title') === 'T2');

reset_all();
$p = wp_insert_post(array('post_title' => 'Before', 'post_content' => '<p>x</p>', 'post_excerpt' => 'D1', 'guid' => repget_identity_guid('s5'), 'meta_input' => array(REPGET_META_ARTICLE => 's5', '_thumbnail_id' => '555', 'rank_math_facebook_title' => 'Filled in before 1.10.0')));
$GLOBALS['attachments'][555] = 'https://site.test/wp-content/uploads/own.jpg';
// Holding what RepGet sends: with no record, the only way a hand-over goes on past the text (1.10.0).
send_article(social_article('s5', 'Before', 'D1', 'https://store.test/a.jpg'));
check('a value there before this plugin wrote anything is kept', m($p, 'rank_math_facebook_title') === 'Filled in before 1.10.0');
check('a post from before 1.10.0 keeps its featured image', get_post_thumbnail_id($p) === 555 && $GLOBALS['images'] === array());
check('...and its social images are that image', m($p, 'rank_math_twitter_image_id') === '555');

echo "\nRANK MATH: the featured image, whoever changes it\n";
reset_all();
$p = send_article(social_article('s6', 'T1', 'D1', 'https://store.test/a.jpg'));
$GLOBALS['attachments'][777] = 'https://site.test/wp-content/uploads/chosen.jpg';
update_post_meta($p, '_thumbnail_id', '777');
repget_social_follow_thumbnail(0, $p, '_thumbnail_id');
check('chosen on this site: the social images follow', m($p, 'rank_math_facebook_image_id') === '777' && m($p, 'rank_math_twitter_image') === 'https://site.test/wp-content/uploads/chosen.jpg');
send_article(social_article('s6', 'T1', 'D1', 'https://store.test/b.jpg'));
check('...and a later picture from RepGet does not replace it', get_post_thumbnail_id($p) === 777 && m($p, 'rank_math_facebook_image_id') === '777');
delete_post_meta($p, '_thumbnail_id');
repget_social_follow_thumbnail(0, $p, '_thumbnail_id');
check('removed: the social images RepGet wrote go with it', m($p, 'rank_math_facebook_image_id') === '' && m($p, 'rank_math_twitter_image') === '');
send_article(social_article('s6', 'T1', 'D1', 'https://store.test/c.jpg'));
check('...and it is not put back', get_post_thumbnail_id($p) === 0);
$other = wp_insert_post(array('post_title' => 'Not RepGet\'s', 'guid' => ''));
update_post_meta($other, '_thumbnail_id', '777');
repget_social_follow_thumbnail(0, $other, '_thumbnail_id');
check('a post that is not RepGet\'s is never touched', social_keys($other) === array());

echo "\nRANK MATH: a picture that failed\n";
reset_all();
$GLOBALS['image_fails'] = true;
$p = send_article(social_article('s7', 'T1', 'D1', 'https://store.test/a.jpg'));
check('no attachment: no social image, and no outside address', m($p, 'rank_math_facebook_image') === '' && m($p, 'rank_math_facebook_image_id') === '');
check('...but the words are there', m($p, 'rank_math_facebook_title') === 'T1');
$GLOBALS['image_fails'] = false;
send_article(social_article('s7', 'T1', 'D1', 'https://store.test/a.jpg'));
$first = get_post_thumbnail_id($p);
check('retried publish: the picture comes, and the social images with it', $first > 0 && m($p, 'rank_math_twitter_image_id') === (string) $first);
$GLOBALS['image_fails'] = true;
send_article(social_article('s7', 'T1', 'D1', 'https://store.test/b.jpg'));
check('a failed replacement keeps the old picture everywhere', get_post_thumbnail_id($p) === $first && m($p, 'rank_math_facebook_image_id') === (string) $first);
$GLOBALS['image_fails'] = false;
send_article(social_article('s7', 'T1', 'D1', 'https://store.test/b.jpg'));
check('...and is tried again at the next hand-over', get_post_thumbnail_id($p) !== $first && m($p, 'rank_math_facebook_image_id') === (string) get_post_thumbnail_id($p));

echo "\nRANK MATH: an article first sent without a picture\n";
reset_all();
$p = send_article(social_article('s8', 'T1', 'D1', null));
check('no featured image, no social image yet', get_post_thumbnail_id($p) === 0 && m($p, 'rank_math_facebook_image') === '');
send_article(social_article('s8', 'T1', 'D1', null));
check('sent again without one: still nothing', get_post_thumbnail_id($p) === 0);
send_article(social_article('s8', 'T1', 'D1', 'https://store.test/late.jpg'));
$late = get_post_thumbnail_id($p);
check('a later picture becomes the featured image', $late > 0);
check('...and both social images', m($p, 'rank_math_facebook_image_id') === (string) $late && m($p, 'rank_math_twitter_image_id') === (string) $late);
send_article(social_article('s8', 'T1', 'D1', 'https://store.test/later.jpg'));
check('...and a picture changed after that replaces it', get_post_thumbnail_id($p) !== $late && m($p, 'rank_math_twitter_image_id') === (string) get_post_thumbnail_id($p));
reset_all();
$p = send_article(social_article('s9', 'T1', 'D1', null));
$GLOBALS['attachments'][888] = 'https://site.test/wp-content/uploads/mine.jpg';
update_post_meta($p, '_thumbnail_id', '888');
send_article(social_article('s9', 'T1', 'D1', 'https://store.test/late.jpg'));
check('a picture chosen on the site meanwhile is not replaced', get_post_thumbnail_id($p) === 888 && $GLOBALS['images'] === array());

echo "\nRANK MATH: the backfill\n";
reset_all();
$GLOBALS['attachments'][900] = 'https://site.test/wp-content/uploads/old.jpg';
$old = array();
for ($i = 1; $i <= 4; $i++) {
    $old[$i] = wp_insert_post(array('post_title' => "Old {$i}", 'post_excerpt' => "Excerpt {$i}", 'guid' => repget_identity_guid("o{$i}"), 'meta_input' => array(REPGET_META_ARTICLE => "o{$i}", '_thumbnail_id' => '900')));
}
update_post_meta($old[2], 'rank_math_twitter_title', 'Written by hand');
update_post_meta($old[3], 'rank_math_title', 'Hand-written SEO title');
update_post_meta($old[3], 'rank_math_description', '%excerpt% | %sitename%');
$bystander = wp_insert_post(array('post_title' => 'Not RepGet\'s', 'guid' => '', 'meta_input' => array('_thumbnail_id' => '900')));
$before = $GLOBALS['meta'];
$r = repget_social_backfill(2);
check('a dry run by default: nothing at all is written', $GLOBALS['meta'] === $before);
check('...it says what it would do', $r['applied'] === false && $r['to_write'] > 0 && count($r['posts']) === 2 && $r['posts'][0]['changes'] === 7);
check('...it is bounded, and says where to go on', $r['next'] === 2);
check('...and reports a hand-written field as kept', $r['posts'][1]['kept'] === array('twitter_title'));
$r = repget_social_backfill(1000);
check('never more than the maximum a run', $r['offset'] === 0 && count($r['posts']) === 4 && $r['next'] === 0 && REPGET_SOCIAL_BACKFILL_MAX === 50);
check('the dry run wrote no record either', m($old[1], REPGET_META_SOCIAL) === '');
$r = repget_social_backfill(2, 0, true);
check('apply: the batch asked for only', m($old[1], 'rank_math_facebook_title') === 'Old 1' && m($old[2], 'rank_math_facebook_image_id') === '900' && m($old[3], 'rank_math_facebook_title') === '');
check('apply: a hand-written field stays', m($old[2], 'rank_math_twitter_title') === 'Written by hand');
$r = repget_social_backfill(2, $r['next'], true);
check('apply, next batch: plain SEO title used, a template is not', m($old[3], 'rank_math_facebook_title') === 'Hand-written SEO title' && m($old[3], 'rank_math_facebook_description') === 'Excerpt 3');
check('posts that are not RepGet\'s are never looked at', social_keys($bystander) === array());
$r = repget_social_backfill(50, 0, false);
check('a second look finds nothing left to do', $r['to_write'] === 0);

echo "\nCHANGED ON THIS SITE (1.11.0): RepGet hears when its post is published, unpublished or moved\n";
/** A person saves the post in WordPress: the row, then core's announcement of it. */
function person_saves($id, $changes) {
    $before = get_post($id);
    $GLOBALS['posts'][$id] = array_merge($GLOBALS['posts'][$id], $changes);
    $after = get_post($id);
    if (isset($changes['post_status'])) repget_post_status_changed($after->post_status, $before->post_status, $after);
    repget_post_address_changed($id, $after, $before);
}
function status_bodies() {
    return array_values(array_filter($GLOBALS['ack_bodies'], function ($b) { return isset($b['event']); }));
}
function delivered_as_draft($id) {
    reset_all();
    $GLOBALS['scheduled'] = array();
    $GLOBALS['queue'] = array($id => article($id, 'Delivered', 'draft', dispatch_uuid(900)));
    repget_sync_locked();
    $GLOBALS['queue'] = array();
    return repget_find_post($id);
}
$p = delivered_as_draft('c1');
check('what the plugin writes itself is not reported a second time', $GLOBALS['scheduled'] === array() && repget_status_reports() === array());
person_saves($p, array('post_title' => 'Edited'));
check('a draft that stays a draft is nobody\'s business', repget_status_reports() === array());
$calls = $GLOBALS['ack_calls'];
person_saves($p, array('post_status' => 'publish'));
check('published by a person: nothing is sent while it is being saved, a run is asked for', $GLOBALS['ack_calls'] === $calls && $GLOBALS['scheduled'] === array('repget_status_event') && count(repget_status_reports()) === 1);
repget_flush_status_reports();
$sent = status_bodies();
check('...then RepGet is told the article, the post, its address and its status', $sent === array(array('event' => 'status', 'articleId' => 'c1', 'remoteId' => $p, 'url' => "https://site.test/?p={$p}", 'status' => 'publish')), json_encode($sent));
check('...and the report is done with', repget_status_reports() === array());
repget_flush_status_reports();
check('nothing waiting, nothing sent', count(status_bodies()) === 1);

person_saves($p, array('post_title' => 'Edited again'));
check('an edit that moves nothing is not reported', repget_status_reports() === array());
person_saves($p, array('post_name' => 'a-better-address'));
check('another address is', count(repget_status_reports()) === 1);
person_saves($p, array('post_status' => 'draft'));
repget_flush_status_reports();
$sent = status_bodies();
check('several changes are one report: how the post stands now', count($sent) === 2 && $sent[1]['status'] === 'draft' && $sent[1]['url'] === null, json_encode($sent));

$p = delivered_as_draft('c2');
person_saves($p, array('post_status' => 'publish'));
$GLOBALS['ack_works'] = false;
repget_flush_status_reports();
check('RepGet does not answer: kept for the hourly check', count(repget_status_reports()) === 1);
$GLOBALS['ack_works'] = true;
repget_cron_sync();
check('...which sends it', count(status_bodies()) === 1 && repget_status_reports() === array());
person_saves($p, array('post_status' => 'trash'));
$GLOBALS['ack_works'] = false;
for ($i = 0; $i < REPGET_STATUS_MAX_TRIES; $i++) repget_flush_status_reports();
check('...and gives up after three days of hourly tries', repget_status_reports() === array());
$GLOBALS['ack_works'] = true;

person_saves($p, array('post_status' => 'publish'));
$GLOBALS['status_unseen'] = true;
repget_flush_status_reports();
repget_flush_status_reports();
check('RepGet could not see the page yet (a page cache): asked again', count(repget_status_reports()) === 1);
repget_flush_status_reports();
check('...three times at most', repget_status_reports() === array());
$GLOBALS['status_unseen'] = false;

person_saves($p, array('post_status' => 'draft'));
$GLOBALS['during_report'] = function () use ($p) { person_saves($p, array('post_status' => 'publish')); };
repget_flush_status_reports();
check('changed again while it was being sent: the newer change is still to be told', count(repget_status_reports()) === 1);
repget_flush_status_reports();
$sent = status_bodies();
check('...and is', end($sent)['status'] === 'publish' && repget_status_reports() === array());

repget_post_deleted($p);
wp_delete_post($p, true);
repget_flush_status_reports();
$sent = status_bodies();
check('deleted for good while live: told as thrown away', end($sent)['status'] === 'trash' && end($sent)['articleId'] === 'c2');

$other = wp_insert_post(array('post_title' => 'The site\'s own post', 'post_status' => 'draft'));
person_saves($other, array('post_status' => 'publish'));
check('a post RepGet did not deliver is never reported', repget_status_reports() === array());

for ($i = 0; $i < 230; $i++) {
    $id = wp_insert_post(array('post_title' => "n{$i}", 'post_status' => 'draft', 'guid' => repget_identity_guid("n{$i}"), 'meta_input' => array(REPGET_META_ARTICLE => "n{$i}")));
    person_saves($id, array('post_status' => 'publish'));
}
$kept = repget_status_reports();
check('the list is bounded, the newest kept', count($kept) === 200 && end($kept)['article_id'] === 'n229');
$calls = $GLOBALS['ack_calls'];
repget_flush_status_reports();
check('...and sent twenty at a time', $GLOBALS['ack_calls'] - $calls === 20 && count(repget_status_reports()) === 180);
repget_forget_connection();
check('disconnecting forgets them: they were for that account', repget_status_reports() === array());

/*
  The 1.7.0 connect flow and updates have their own stubbed-WordPress harness
  (connect-flow.php). It runs in a SEPARATE PHP process - both files define
  the same WordPress stubs and eval the plugin, which one process cannot do
  twice - and is started from here so `npm run plugin:test` runs both.

  Its output comes back through a pipe and is printed from here. Handing the
  child this process's STDOUT instead lets it overwrite what was printed
  above when the output is a file (seen on Windows).
*/
echo "\n=== connect-flow.php ===\n";
$child = proc_open(
    array(PHP_BINARY, __DIR__ . '/connect-flow.php', $argv[1]),
    array(1 => array('pipe', 'w'), 2 => array('redirect', 1)),
    $pipes
);
$child_status = 1;
if (is_resource($child)) {
    echo stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    $child_status = proc_close($child);
}
check('connect-flow.php passed', $child_status === 0, '(exit ' . $child_status . ')');

echo "\n" . ($failures === 0 ? "ALL PASSED" : "{$failures} FAILURE(S)") . "\n";
exit($failures === 0 ? 0 : 1);
