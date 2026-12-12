<?php
/**
 * Theme 1.4.4 "Updates" check, in a disposable local WordPress only
 * (Playground, WP_ENVIRONMENT_TYPE local). Never on the live site.
 *
 * Loaded by updates-mu.php for /?dumitru_updates_test=<step>&connector=<path>:
 *   setup   - Polylang languages (en default, it, ro), language in the URL
 *             (/it/, /ro/; none for English), pretty links, theme on;
 *   pages   - front and blog pages in three languages, rewrite rules;
 *   publish - Daniel's own posts (older), then RepGet articles through the
 *             REAL connector's sync with a stand-in RepGet: two English
 *             originals and their Italian and Romanian translations;
 *   resend  - RepGet sends one again after Daniel moved it out of Updates;
 *   state   - JSON: every post's language, categories and the Updates terms.
 * updates-check.mjs drives the steps and reads the pages.
 *
 * @package Dumitru
 */

if ( ! defined( 'ABSPATH' ) || 'local' !== wp_get_environment_type() ) {
	exit;
}

$step = isset( $_GET['dumitru_updates_test'] ) ? sanitize_key( $_GET['dumitru_updates_test'] ) : '';
wp_set_current_user( 1 );
header( 'Content-Type: application/json' );

if ( 'setup' === $step ) {
	$model = PLL()->model;
	$have  = (array) $model->get_languages_list( array( 'fields' => 'slug' ) );
	$order = 0;
	foreach ( array( array( 'English', 'en', 'en_US', 'gb' ), array( 'Italiano', 'it', 'it_IT', 'it' ), array( 'Română', 'ro', 'ro_RO', 'ro' ) ) as $lang ) {
		$order++;
		if ( in_array( $lang[1], $have, true ) ) {
			continue;
		}
		$args = array( 'name' => $lang[0], 'slug' => $lang[1], 'locale' => $lang[2], 'rtl' => false, 'term_group' => $order, 'flag' => $lang[3] );
		$made = isset( $model->languages ) && is_object( $model->languages ) && method_exists( $model->languages, 'add' ) ? $model->languages->add( $args ) : $model->add_language( $args );
		if ( is_wp_error( $made ) ) {
			wp_die( esc_html( $made->get_error_message() ) );
		}
		$model->clean_languages_cache();
	}
	foreach ( array( 'force_lang' => 1, 'hide_default' => true, 'rewrite' => true, 'redirect_lang' => true, 'browser' => false ) as $key => $value ) {
		PLL()->options->set( $key, $value );
	}
	PLL()->options->save();
	update_option( 'permalink_structure', '/%postname%/' );
	update_option( 'posts_per_page', 3 );
	switch_theme( 'dumitru' );
	echo wp_json_encode( array( 'languages' => PLL()->model->get_languages_list( array( 'fields' => 'slug' ) ) ) );
	exit;
}

if ( 'pages' === $step ) {
	$make = function ( $title, $lang ) {
		$id = wp_insert_post( array( 'post_title' => $title, 'post_name' => sanitize_title( $title ), 'post_status' => 'publish', 'post_type' => 'page' ) );
		pll_set_post_language( $id, $lang );
		return (int) $id;
	};
	$home = array( 'en' => $make( 'Home', 'en' ), 'it' => $make( 'Home IT', 'it' ), 'ro' => $make( 'Home RO', 'ro' ) );
	$blog = array( 'en' => $make( 'Blog', 'en' ), 'it' => $make( 'Articoli', 'it' ), 'ro' => $make( 'Articole', 'ro' ) );
	pll_save_post_translations( $home );
	pll_save_post_translations( $blog );
	update_option( 'show_on_front', 'page' );
	update_option( 'page_on_front', $home['en'] );
	update_option( 'page_for_posts', $blog['en'] );
	flush_rewrite_rules();
	echo wp_json_encode( array( 'home' => $home, 'blog' => $blog ) );
	exit;
}

// The real connector, with RepGet stood in for.
$connector = isset( $_GET['connector'] ) ? wp_unslash( $_GET['connector'] ) : '';
if ( in_array( $step, array( 'publish', 'resend' ), true ) ) {
	require $connector;
	update_option( REPGET_OPTION_KEY, 'test-key-not-real' );
	$GLOBALS['queue'] = array();
	add_filter(
		'pre_http_request',
		function ( $pre, $args, $url ) {
			$reply = function ( $body ) {
				return array( 'headers' => array(), 'body' => $body, 'cookies' => array(), 'response' => array( 'code' => 200, 'message' => 'OK' ), 'filename' => null );
			};
			$path = wp_parse_url( $url, PHP_URL_PATH );
			if ( '/api/plugin/articles' === $path ) {
				$GLOBALS['sent_languages'] = isset( $args['headers']['X-RepGet-Languages'] ) ? $args['headers']['X-RepGet-Languages'] : null;
				return $reply( wp_json_encode( array( 'ok' => true, 'storage' => array(), 'articles' => array_values( $GLOBALS['queue'] ) ) ) );
			}
			if ( '/api/plugin/published' === $path ) {
				$sent                    = json_decode( $args['body'], true );
				$GLOBALS['reports'][]    = $sent;
				unset( $GLOBALS['queue'][ $sent['articleId'] ] );
				return $reply( wp_json_encode( array( 'ok' => true ) ) );
			}
			return $reply( '{}' );
		},
		10,
		3
	);
	$article = function ( $id, $title, $extra = array() ) {
		return array_merge(
			array(
				'id'       => $id,
				'title'    => $title,
				'slug'     => sanitize_title( $title ),
				'html'     => '<p>' . esc_html( $title ) . '.</p>',
				'status'   => 'publish',
				'dispatch' => array( 'id' => wp_generate_uuid4(), 'revision' => md5( $title . wp_json_encode( $extra ) . microtime() ) ),
			),
			$extra
		);
	};
}

if ( 'publish' === $step ) {
	// The theme makes the category when the owner opens the dashboard (its admin_init hook).
	dumitru_updates_install();

	// Daniel's own posts: older than anything RepGet sends.
	$stories = array();
	foreach ( array( 'en' => 'Stories & Projects', 'it' => 'Storie e Progetti', 'ro' => 'Povești și Proiecte' ) as $lang => $name ) {
		$made = wp_insert_term( $name, 'category', array( 'slug' => sanitize_title( $name ) ) );
		$stories[ $lang ] = (int) $made['term_id'];
		pll_set_term_language( $stories[ $lang ], $lang );
	}
	pll_save_term_translations( $stories );
	foreach ( array( 'en', 'it', 'ro' ) as $lang ) {
		foreach ( array( 'Old' => '2026-10-01 10:00:00', 'New' => '2026-11-15 10:00:00' ) as $age => $date ) {
			$id = wp_insert_post( array( 'post_title' => "Manual {$age} {$lang}", 'post_status' => 'publish', 'post_type' => 'post', 'post_date' => $date, 'post_category' => array( $stories[ $lang ] ) ) );
			pll_set_post_language( $id, $lang );
		}
	}

	// RepGet: two originals, then their translations (each sync is one RepGet check).
	$GLOBALS['queue']['u1'] = $article( 'u1', 'Update One' );
	$GLOBALS['queue']['u2'] = $article( 'u2', 'Update Two' );
	$first                  = repget_sync_locked();
	foreach ( array( 'u1', 'u2' ) as $of ) {
		$GLOBALS['queue'][ $of . 'it' ] = $article( $of . 'it', ucwords( str_replace( 'u', 'Aggiornamento ', $of ) ), array( 'translationOf' => $of, 'language' => 'it' ) );
		$GLOBALS['queue'][ $of . 'ro' ] = $article( $of . 'ro', ucwords( str_replace( 'u', 'Noutate ', $of ) ), array( 'translationOf' => $of, 'language' => 'ro' ) );
	}
	$second = repget_sync_locked();
	echo wp_json_encode(
		array(
			'synced'    => array( $first, $second ),
			'languages' => isset( $GLOBALS['sent_languages'] ) ? $GLOBALS['sent_languages'] : null,
			'errors'    => array_values( array_filter( wp_list_pluck( (array) $GLOBALS['reports'], 'error' ) ) ),
		)
	);
	exit; // The theme files RepGet's posts on shutdown, after this.
}

if ( 'resend' === $step ) {
	$GLOBALS['queue']['u2'] = $article( 'u2', 'Update Two' );
	$GLOBALS['queue']['u2']['html'] = '<p>Update Two, rewritten.</p>';
	echo wp_json_encode( array( 'synced' => repget_sync_locked() ) );
	exit;
}

if ( 'move' === $step ) {
	// Daniel moves Update Two (English) to Stories & Projects himself.
	$found = get_posts( array( 'title' => 'Update Two', 'post_type' => 'post', 'lang' => '', 'numberposts' => 1 ) );
	$stories = get_terms( array( 'taxonomy' => 'category', 'slug' => 'stories-projects', 'hide_empty' => false, 'lang' => '', 'fields' => 'ids' ) );
	wp_set_post_categories( $found[0]->ID, array( (int) $stories[0] ) );
	echo wp_json_encode( array( 'moved' => $found[0]->ID ) );
	exit;
}

if ( 'state' === $step ) {
	$posts = array();
	foreach ( get_posts( array( 'post_type' => 'post', 'numberposts' => -1, 'lang' => '', 'orderby' => 'ID', 'order' => 'ASC' ) ) as $post ) {
		$posts[ $post->post_title ] = array(
			'lang'         => pll_get_post_language( $post->ID ),
			'categories'   => array_map( 'html_entity_decode', wp_list_pluck( get_the_category( $post->ID ), 'name' ) ),
			'translations' => pll_get_post_translations( $post->ID ),
			'repget'       => (string) get_post_meta( $post->ID, '_repget_article_id', true ),
		);
	}
	$terms = array();
	foreach ( dumitru_updates_terms() as $lang => $term_id ) {
		$term             = get_term( $term_id, 'category' );
		$terms[ $lang ]   = array( 'name' => $term->name, 'slug' => $term->slug, 'lang' => pll_get_term_language( $term_id ), 'translations' => pll_get_term_translations( $term_id ) );
	}
	ob_start();
	dumitru_posts_section( array( 'count' => 4 ) );
	preg_match_all( '~class="post-row__title"[^>]*>([^<]+)<~', ob_get_clean(), $m );
	echo wp_json_encode(
		array(
			'posts'       => $posts,
			'terms'       => $terms,
			'home_titles' => array_values( array_map( 'trim', $m[1] ) ),
			'polylang'    => POLYLANG_VERSION,
			'theme'       => DUMITRU_VERSION,
		)
	);
	exit;
}

wp_die( 'unknown step' );
