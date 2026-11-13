<?php
/**
 * LOCAL REHEARSAL ONLY. Never run this on the live site.
 *
 * Builds a disposable WordPress that looks like the live site before 1.4.0:
 * the preview seed's test content, the home page made by the theme's own
 * "Set up the home page in Elementor" button, and /blog as an ordinary page
 * (not the posts page), as it is live. Then deploy/setup-site.mjs runs
 * against it exactly as it will run live.
 *
 * Also: 12 more test posts (blog pagination), an Application Password for
 * the set-up script (written to /rehearsal/cred.json, a throwaway folder),
 * and a must-use plugin that keeps outgoing mail in /rehearsal/mail/ and can
 * pretend this address is the live one (to test Analytics).
 *
 * @package Dumitru
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
wp_set_current_user( 1 );

require '/preview/seed.php';

// The live site still has WordPress's sample post.
wp_insert_post(
	array(
		'post_type'    => 'post',
		'post_status'  => 'publish',
		'post_title'   => 'Hello world!',
		'post_name'    => 'hello-world',
		'post_content' => '<!-- wp:paragraph --><p>Welcome to WordPress. This is your first post. Edit or delete it, then start writing!</p><!-- /wp:paragraph -->',
		'post_date'    => gmdate( 'Y-m-d H:i:s', strtotime( '-200 days' ) ),
	)
);
for ( $i = 1; $i <= 12; $i++ ) {
	wp_insert_post(
		array(
			'post_type'    => 'post',
			'post_status'  => 'publish',
			'post_title'   => sprintf( 'TEST POST: pagination %02d', $i ),
			'post_excerpt' => 'Test post for the blog list and its pages.',
			'post_content' => '<!-- wp:paragraph --><p>Test post.</p><!-- /wp:paragraph -->',
			'post_date'    => gmdate( 'Y-m-d H:i:s', strtotime( '-' . ( 3 + $i ) . ' days' ) ),
		)
	);
}

$home = dumitru_elementor_setup_home( true );
if ( is_wp_error( $home ) ) {
	throw new Exception( 'Home set-up failed: ' . $home->get_error_message() );
}
update_option( 'page_for_posts', 0 );
update_option( 'blog_public', 0 );

$created = WP_Application_Passwords::create_new_application_password( 1, array( 'name' => 'rehearsal' ) );
if ( is_wp_error( $created ) ) {
	throw new Exception( 'Application password: ' . $created->get_error_message() );
}
file_put_contents(
	'/rehearsal/cred.json',
	wp_json_encode(
		array(
			'url'      => home_url(),
			'user'     => 'admin',
			'password' => $created[0],
		)
	)
);

wp_mkdir_p( WP_CONTENT_DIR . '/mu-plugins' );
copy( '/preview/e2e/rehearsal-mu.php', WP_CONTENT_DIR . '/mu-plugins/rehearsal.php' );
echo 'rehearsal ready, home ' . (int) $home;
