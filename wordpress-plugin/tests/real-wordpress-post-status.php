<?php
/**
 * Changes made on the site (1.11.0) against a REAL WordPress.
 *
 *   php wordpress-plugin/tests/real-wordpress-post-status.php <wordpress dir> <plugin file>
 *
 * The WordPress dir needs a wp-config.php pointing at a DISPOSABLE database,
 * installed with install-wordpress.php; this script writes posts and options.
 * Never point it at a real site. RepGet is never contacted: every outbound
 * request the plugin makes is answered by a pre_http_request filter here.
 *
 * What it shows, with WordPress's own saving, trash and deleting:
 *  - a draft RepGet delivered and a person published is reported, with its
 *    real address, from WordPress's cron - the save itself sends nothing;
 *  - back to draft, another address, the trash and a deletion are reported;
 *  - an edit that changes none of these, and the site's own posts, are not;
 *  - what the plugin writes itself is not reported a second time.
 */

if ($argc < 3) {
    fwrite(STDERR, "usage: php real-wordpress-post-status.php <wordpress dir> <plugin file>\n");
    exit(2);
}
define('WP_USE_THEMES', false);
$_SERVER['HTTP_HOST'] = 'wp.test';
$_SERVER['REQUEST_URI'] = '/';
require rtrim($argv[1], '/\\') . '/wp-load.php';
require $argv[2];

$failures = 0;
function check($label, $cond, $detail = '') {
    global $failures;
    echo ($cond ? "  ok    " : "  FAIL  ") . $label . ($cond ? '' : " {$detail}") . "\n";
    if (!$cond) $failures++;
}

$GLOBALS['queue'] = array();
$GLOBALS['reports'] = array();
$GLOBALS['requests'] = 0;
update_option(REPGET_OPTION_KEY, 'test-key-not-real');
delete_option(REPGET_OPTION_STATUS_REPORTS);
delete_option(REPGET_OPTION_PENDING_ACK);
wp_clear_scheduled_hook('repget_status_event');
add_filter('pre_http_request', function ($pre, $args, $url) {
    $GLOBALS['requests']++;
    $path = parse_url($url, PHP_URL_PATH);
    $body = array();
    if ($path === '/api/plugin/articles') {
        $body = array('ok' => true, 'articles' => array_values($GLOBALS['queue']));
    } elseif ($path === '/api/plugin/published') {
        $sent = json_decode($args['body'], true);
        $GLOBALS['reports'][] = $sent;
        unset($GLOBALS['queue'][$sent['articleId']]);
        $body = array('ok' => true, 'recorded' => 'published');
    }
    return array('headers' => array(), 'body' => wp_json_encode($body), 'cookies' => array(), 'response' => array('code' => 200, 'message' => 'OK'), 'filename' => null);
}, 10, 3);

/** An article delivered by RepGet's own check, as a draft or live. */
function delivered($id, $status) {
    $GLOBALS['queue'][$id] = array(
        'id' => $id, 'title' => "Article {$id}", 'slug' => "article-{$id}", 'html' => '<p>Text.</p>', 'excerpt' => 'x',
        'status' => $status, 'dispatch' => array('id' => wp_generate_uuid4(), 'revision' => 'r1'),
    );
    repget_sync_locked();
    $GLOBALS['reports'] = array();
    return repget_find_post($id);
}
/** What RepGet is told when WordPress's cron gets to it. */
function cron_run() {
    $GLOBALS['reports'] = array();
    wp_clear_scheduled_hook('repget_status_event');
    do_action('repget_status_event');
    return $GLOBALS['reports'];
}

echo "\nPUBLISHED BY A PERSON\n";
$post = delivered('st1', 'draft');
check('(setup) delivered as a draft', get_post_status($post) === 'draft');
check('the plugin\'s own writing leaves nothing to report', repget_status_reports() === array() && !wp_next_scheduled('repget_status_event'));
wp_update_post(array('ID' => $post, 'post_content' => '<p>Edited.</p>'));
check('an edit of the draft is not reported', repget_status_reports() === array());
$before = $GLOBALS['requests'];
wp_publish_post($post);
check('the save sent nothing, and asked WordPress\'s cron for a run', $GLOBALS['requests'] === $before && (bool) wp_next_scheduled('repget_status_event'));
$sent = cron_run();
check('reported once, with the article, the post, its address and its status', count($sent) === 1
    && $sent[0] === array('event' => 'status', 'articleId' => 'st1', 'remoteId' => $post, 'url' => get_permalink($post), 'status' => 'publish'), wp_json_encode($sent));
check('nothing left to report', repget_status_reports() === array() && cron_run() === array());

echo "\nWHILE IT IS LIVE\n";
wp_update_post(array('ID' => $post, 'post_content' => '<p>Edited once more.</p>'));
check('an edit of the text is not reported', cron_run() === array());
wp_update_post(array('ID' => $post, 'post_name' => 'another-address'));
$sent = cron_run();
check('another address is', count($sent) === 1 && $sent[0]['status'] === 'publish' && $sent[0]['url'] === get_permalink($post), wp_json_encode($sent));
wp_update_post(array('ID' => $post, 'post_status' => 'draft'));
$sent = cron_run();
check('back to draft is', count($sent) === 1 && $sent[0]['status'] === 'draft' && $sent[0]['url'] === null, wp_json_encode($sent));
wp_update_post(array('ID' => $post, 'post_status' => 'publish'));
wp_trash_post($post);
$sent = cron_run();
check('published and thrown away at once: one report, as it stands', count($sent) === 1 && $sent[0]['status'] === 'trash', wp_json_encode($sent));

$post = delivered('st2', 'publish');
wp_delete_post($post, true);
$sent = cron_run();
check('deleted for good while live: told as thrown away', count($sent) === 1 && $sent[0]['articleId'] === 'st2' && $sent[0]['status'] === 'trash', wp_json_encode($sent));

echo "\nTHE SITE'S OWN POSTS\n";
$own = wp_insert_post(array('post_title' => 'Their own', 'post_content' => 'x', 'post_status' => 'publish'));
wp_update_post(array('ID' => $own, 'post_status' => 'draft'));
wp_delete_post($own, true);
check('never reported', repget_status_reports() === array() && !wp_next_scheduled('repget_status_event'));

foreach (get_posts(array('post_type' => 'any', 'post_status' => array('publish', 'draft', 'trash'), 'numberposts' => -1, 'meta_key' => REPGET_META_ARTICLE, 'fields' => 'ids')) as $id) {
    if (strpos((string) get_post_meta($id, REPGET_META_ARTICLE, true), 'st') === 0) wp_delete_post($id, true);
}
delete_option(REPGET_OPTION_STATUS_REPORTS);
wp_clear_scheduled_hook('repget_status_event');

echo "\n" . ($failures === 0 ? "ALL PASSED" : "{$failures} FAILURE(S)") . "\n";
exit($failures === 0 ? 0 : 1);
