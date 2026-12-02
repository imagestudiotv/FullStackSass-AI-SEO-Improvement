<?php
/**
 * Translations with Polylang (1.10.1) against a REAL WordPress and a REAL Polylang.
 *
 *   php wordpress-plugin/tests/real-wordpress-polylang.php <wordpress dir> <plugin file> --setup
 *   php wordpress-plugin/tests/real-wordpress-polylang.php <wordpress dir> <plugin file>
 *
 * The WordPress dir needs a wp-config.php pointing at a DISPOSABLE database,
 * installed with install-wordpress.php, and the free Polylang plugin unpacked
 * in its wp-content/plugins/polylang. The first run (--setup) adds Polylang's
 * languages - English (default), Italian, Romanian - and exits: Polylang only
 * starts working on a site that has languages in the request after they were
 * added. This script writes posts, terms and options. Never point it at a real
 * site. RepGet is never contacted: the check's answer is served by a
 * pre_http_request filter here.
 *
 * Polylang answers most of WPML's calls but not wpml_set_element_language_details,
 * and gives a post with no translations no translation group, so the plugin
 * files translations through Polylang's own functions. What it shows:
 *  - each check tells RepGet the site's Polylang languages, its default first;
 *  - an original is published under the site's default language;
 *  - a translation becomes a post of its own, under its language, in the
 *    original's translation group, with the original's categories in that
 *    language (none where Polylang has no version), never the original's
 *    language, and with its links pointing at their versions in its language;
 *  - an update changes the text and keeps the language, group and the owner's
 *    categories;
 *  - nothing is written - and RepGet is told why - for a language the site
 *    does not have, before the original is on the site, in the original's own
 *    language, or when the original already has a version RepGet did not write.
 */

if ($argc < 3) {
    fwrite(STDERR, "usage: php real-wordpress-polylang.php <wordpress dir> <plugin file> [--setup]\n");
    exit(2);
}
define('WP_USE_THEMES', false);
$_SERVER['HTTP_HOST'] = 'wp.test';
$_SERVER['REQUEST_URI'] = '/';

// Polylang active as WordPress starts (added to any hooks set before this script).
$setup = isset($argv[3]) && $argv[3] === '--setup';
$GLOBALS['wp_filter'] = isset($GLOBALS['wp_filter']) && is_array($GLOBALS['wp_filter']) ? $GLOBALS['wp_filter'] : array();
$GLOBALS['wp_filter']['option_active_plugins'][10][] = array(
    'function' => function ($plugins) {
        $plugins = is_array($plugins) ? $plugins : array();
        $plugins[] = 'polylang/polylang.php';
        return array_values(array_unique($plugins));
    },
    'accepted_args' => 1,
);
if ($setup) {
    // With no language yet, Polylang starts only on its admin screens: start it as there.
    $GLOBALS['wp_filter']['pll_model'][10][] = array('function' => function () { return 'PLL_Admin_Model'; }, 'accepted_args' => 1);
    $GLOBALS['wp_filter']['pll_context'][10][] = array('function' => function () { return 'PLL_Admin'; }, 'accepted_args' => 1);
}
require rtrim($argv[1], '/\\') . '/wp-load.php';

if (!function_exists('PLL') || !defined('POLYLANG_VERSION')) {
    fwrite(STDERR, "Polylang is not in wp-content/plugins/polylang\n");
    exit(2);
}

if ($setup) {
    $model = PLL()->model;
    $have = (array) $model->get_languages_list(array('fields' => 'slug'));
    $order = 0;
    foreach (array(array('English', 'en', 'en_US', 'gb'), array('Italiano', 'it', 'it_IT', 'it'), array('Română', 'ro', 'ro_RO', 'ro')) as $lang) {
        $order++;
        if (in_array($lang[1], $have, true)) continue;
        $args = array('name' => $lang[0], 'slug' => $lang[1], 'locale' => $lang[2], 'rtl' => false, 'term_group' => $order, 'flag' => $lang[3]);
        $made = isset($model->languages) && is_object($model->languages) && method_exists($model->languages, 'add')
            ? $model->languages->add($args)
            : $model->add_language($args);
        if (is_wp_error($made)) {
            fwrite(STDERR, $made->get_error_message() . "\n");
            exit(1);
        }
        $model->clean_languages_cache();
    }
    echo "Polylang " . POLYLANG_VERSION . ": " . implode(',', (array) PLL()->model->get_languages_list(array('fields' => 'slug'))) . "\n";
    exit(0);
}

require $argv[2];

global $wpdb;
$failures = 0;
function check($label, $cond, $detail = '') {
    global $failures;
    echo ($cond ? "  ok    " : "  FAIL  ") . $label . ($cond ? '' : " {$detail}") . "\n";
    if (!$cond) $failures++;
}

// ------------------------------------------------------------- fake RepGet --
$GLOBALS['queue'] = array();
$GLOBALS['reports'] = array();
update_option(REPGET_OPTION_KEY, 'test-key-not-real');
add_filter('pre_http_request', function ($pre, $args, $url) {
    $reply = function ($body) {
        return array('headers' => array(), 'body' => $body, 'cookies' => array(), 'response' => array('code' => 200, 'message' => 'OK'), 'filename' => null);
    };
    $path = parse_url($url, PHP_URL_PATH);
    if ($path === '/api/plugin/articles') {
        $GLOBALS['sent_languages'] = isset($args['headers']['X-RepGet-Languages']) ? $args['headers']['X-RepGet-Languages'] : null;
        return $reply(wp_json_encode(array('ok' => true, 'storage' => array(), 'articles' => array_values($GLOBALS['queue']))));
    }
    if ($path === '/api/plugin/published') {
        $sent = json_decode($args['body'], true);
        $GLOBALS['reports'][] = $sent;
        unset($GLOBALS['queue'][$sent['articleId']]);
        return $reply(wp_json_encode(array('ok' => true)));
    }
    return $reply('{}');
}, 10, 3);

function article($id, $title, $html, $extra = array()) {
    return array_merge(array(
        'id' => $id, 'title' => $title, 'slug' => sanitize_title($title), 'html' => $html, 'status' => 'publish',
        'dispatch' => array('id' => wp_generate_uuid4(), 'revision' => md5($title . $html . wp_json_encode($extra))),
    ), $extra);
}
function post_for($article_id) {
    $id = repget_find_post($article_id);
    return $id > 0 ? get_post($id) : null;
}
function last_report() {
    return $GLOBALS['reports'] ? $GLOBALS['reports'][count($GLOBALS['reports']) - 1] : null;
}
function cats($post_id) {
    $ids = wp_get_object_terms($post_id, 'category', array('fields' => 'ids'));
    return is_wp_error($ids) ? array() : array_map('intval', $ids);
}
function category_in($name, $lang) {
    $found = get_terms(array('taxonomy' => 'category', 'name' => $name, 'hide_empty' => false, 'lang' => ''));
    if ($found && !is_wp_error($found)) return (int) $found[0]->term_id;
    $made = wp_insert_term($name, 'category', array('slug' => sanitize_title($name) . '-' . $lang));
    if (is_wp_error($made)) return 0;
    pll_set_term_language((int) $made['term_id'], $lang);
    return (int) $made['term_id'];
}
function site_post($title, $lang) {
    $id = wp_insert_post(array('post_title' => $title, 'post_name' => sanitize_title($title), 'post_status' => 'publish', 'post_type' => 'post'));
    pll_set_post_language($id, $lang);
    return (int) $id;
}

// Clean slate for posts this script makes.
$old = $wpdb->get_col($wpdb->prepare("SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = %s", REPGET_META_ARTICLE));
$old = array_merge($old, $wpdb->get_col("SELECT ID FROM {$wpdb->posts} WHERE post_title LIKE 'Villa %' OR post_title LIKE 'Theirs:%'"));
foreach (array_unique(array_map('intval', $old)) as $id) wp_delete_post($id, true);
$wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->options} WHERE option_name = %s", REPGET_LOCK));
delete_option(REPGET_OPTION_PENDING_ACK);

echo "\nWordPress " . get_bloginfo('version') . ", Polylang " . POLYLANG_VERSION . ", languages " . implode(',', pll_languages_list(array('fields' => 'slug'))) . "\n";
check('the plugin files translations with Polylang', repget_multilingual() === 'polylang', repget_multilingual());

// Weddings in English and Italian (no Romanian version); a site post with an Italian version.
$cat_en = category_in('Weddings', 'en');
$cat_it = category_in('Matrimoni', 'it');
pll_save_term_translations(array('en' => $cat_en, 'it' => $cat_it));
$villa_en = site_post('Villa Balbianello guide', 'en');
$villa_it = site_post('Villa Balbianello guida', 'it');
pll_save_post_translations(array('en' => $villa_en, 'it' => $villa_it));
$carlotta = site_post('Villa Carlotta guide', 'en');
$link_villa = get_permalink($villa_en);
$link_carlotta = get_permalink($carlotta);

echo "\nAN ORIGINAL is published under the site's default language\n";
$GLOBALS['queue']['en1'] = article('en1', 'Getting married on Lake Como', '<p>See <a href="' . $link_villa . '">the villa</a> and <a href="' . $link_carlotta . '#garden">Carlotta</a>.</p>');
repget_sync_locked();
$original = post_for('en1');
check('published', $original && $original->post_status === 'publish');
check('...under English, the default', $original && pll_get_post_language($original->ID) === 'en', $original ? var_export(pll_get_post_language($original->ID), true) : '');
check('each check tells RepGet the site\'s Polylang languages, its default first', $GLOBALS['sent_languages'] === 'en,it,ro', var_export($GLOBALS['sent_languages'], true));
wp_set_object_terms($original->ID, array($cat_en), 'category');

echo "\nA TRANSLATION is filed under its language, in its original's group\n";
$GLOBALS['queue']['it1'] = article('it1', 'Sposarsi sul Lago di Como', '<p>Vedi <a href="' . $link_villa . '">la villa</a> e <a href="' . $link_carlotta . '#garden">Carlotta</a>.</p>', array('translationOf' => 'en1', 'language' => 'it'));
$r = repget_sync_locked();
$it = post_for('it1');
check('sync completed', $r === 1, is_wp_error($r) ? $r->get_error_message() : var_export($r, true));
check('the translation is a post of its own, published', $it && $it->ID !== $original->ID && $it->post_status === 'publish' && $it->post_title === 'Sposarsi sul Lago di Como');
check('...under Italian', $it && pll_get_post_language($it->ID) === 'it', $it ? var_export(pll_get_post_language($it->ID), true) : '');
check('...in the original\'s group: Polylang finds it as its Italian version', $it && (int) pll_get_post($original->ID, 'it') === $it->ID && (int) pll_get_post($it->ID, 'en') === $original->ID);
check('...the original keeps English', pll_get_post_language($original->ID) === 'en');
check('...with the original\'s category in Italian', $it && cats($it->ID) === array($cat_it), $it ? wp_json_encode(cats($it->ID)) : '');
check('...a link to a post with an Italian version points at it', $it && strpos($it->post_content, 'href="' . get_permalink($villa_it) . '"') !== false, $it ? $it->post_content : '');
check('...a link to a post without one is kept as it was', $it && strpos($it->post_content, 'href="' . $link_carlotta . '#garden"') !== false);
check('RepGet is told it is live, at its address', last_report() && last_report()['articleId'] === 'it1' && last_report()['url'] === get_permalink($it->ID) && empty(last_report()['error']), wp_json_encode(last_report()));

$GLOBALS['queue']['ro1'] = article('ro1', 'Căsătoria pe Lacul Como', '<p>x</p>', array('translationOf' => 'en1', 'language' => 'ro'));
repget_sync_locked();
$ro = post_for('ro1');
check('a second translation joins the same group', $ro && pll_get_post_language($ro->ID) === 'ro' && count(pll_get_post_translations($original->ID)) === 3, $ro ? wp_json_encode(pll_get_post_translations($original->ID)) : wp_json_encode(last_report()));
check('...and is never given the English category (Weddings has no Romanian version)', $ro && !in_array($cat_en, cats($ro->ID), true), $ro ? wp_json_encode(cats($ro->ID)) : '');

echo "\nAN UPDATE of a translation\n";
$cat_owner = category_in('Scelta mia', 'it');
wp_set_object_terms($it->ID, array($cat_owner), 'category');
$GLOBALS['queue']['it1'] = article('it1', 'Sposarsi sul Lago di Como', '<p>Nuovo testo.</p>', array('translationOf' => 'en1', 'language' => 'it'));
repget_sync_locked();
$it = get_post($it->ID);
check('changes its text, in the same post', strpos($it->post_content, 'Nuovo testo.') !== false && post_for('it1')->ID === $it->ID);
check('...keeps its language and group', pll_get_post_language($it->ID) === 'it' && (int) pll_get_post($original->ID, 'it') === $it->ID);
check('...and the category the owner gave it', cats($it->ID) === array($cat_owner), wp_json_encode(cats($it->ID)));

echo "\nNOTHING IS WRITTEN, and RepGet is told why\n";
$count = function () { global $wpdb; return (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_type = 'post' AND post_status <> 'auto-draft'"); };
$before = $count();
$GLOBALS['queue']['it0'] = article('it0', 'Sposarsi altrove', '<p>x</p>', array('translationOf' => 'missing-original', 'language' => 'it'));
repget_sync_locked();
check('before the original is on the site', $count() === $before && strpos((string) last_report()['error'], 'not on this site') !== false, wp_json_encode(last_report()));
$GLOBALS['queue']['fr1'] = article('fr1', 'Se marier', '<p>x</p>', array('translationOf' => 'en1', 'language' => 'fr'));
repget_sync_locked();
check('for a language the site does not have', $count() === $before && strpos((string) last_report()['error'], 'not one of this site') !== false, wp_json_encode(last_report()));
$GLOBALS['queue']['en1b'] = article('en1b', 'Same language', '<p>x</p>', array('translationOf' => 'en1', 'language' => 'en'));
repget_sync_locked();
check('in the original\'s own language', $count() === $before && strpos((string) last_report()['error'], 'already in') !== false, wp_json_encode(last_report()));
$GLOBALS['queue']['en2'] = article('en2', 'Villa elopement', '<p>x</p>');
repget_sync_locked();
$en2 = post_for('en2');
$theirs = site_post('Theirs: fuga in villa', 'it');
pll_save_post_translations(array('en' => $en2->ID, 'it' => $theirs));
$before = $count();
$GLOBALS['queue']['it2'] = article('it2', 'Fuga d\'amore in villa', '<p>x</p>', array('translationOf' => 'en2', 'language' => 'it'));
repget_sync_locked();
check('when the original already has a version RepGet did not write', $count() === $before && strpos((string) last_report()['error'], 'already has') !== false, wp_json_encode(last_report()));
check('...and that version is untouched', get_post($theirs)->post_title === 'Theirs: fuga in villa' && (int) pll_get_post($en2->ID, 'it') === $theirs);

// The tests after this one share the database: leave it as found (Polylang's languages stay, unused once it is off).
$made = $wpdb->get_col($wpdb->prepare("SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = %s", REPGET_META_ARTICLE));
foreach (array_unique(array_map('intval', array_merge($made, array($villa_en, $villa_it, $carlotta, $theirs)))) as $id) wp_delete_post($id, true);
foreach (array($cat_en, $cat_it, $cat_owner) as $term_id) wp_delete_term($term_id, 'category');
$wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->options} WHERE option_name = %s", REPGET_LOCK));
delete_option(REPGET_OPTION_PENDING_ACK);

echo "\n" . ($failures ? "{$failures} FAILED" : 'all passed') . "\n";
exit($failures ? 1 : 0);
