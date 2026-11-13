<?php
/**
 * Administrator setup endpoints (/wp-json/dumitru/v1/…), used to set the site
 * up remotely with an Application Password instead of clicking through the
 * admin: Elementor page content, Polylang languages and translated pages,
 * the Newsletter plugin's sign-up rules, and a few WordPress options.
 *
 * Off by default: they answer only while the setting dumitru_setup_api is on
 * (PUT /wp-json/wp/v2/settings {"dumitru_setup_api": true}), and only to a
 * user who can manage options. Switch it off again after setup.
 *
 * @package Dumitru
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Who may call: an administrator, while the switch is on.
 *
 * @return true|WP_Error
 */
function dumitru_setup_permission() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return new WP_Error( 'dumitru_forbidden', __( 'Administrators only.', 'dumitru' ), array( 'status' => 403 ) );
	}
	if ( ! get_option( 'dumitru_setup_api', false ) ) {
		return new WP_Error( 'dumitru_setup_off', __( 'The setup endpoints are switched off (setting dumitru_setup_api).', 'dumitru' ), array( 'status' => 403 ) );
	}
	return true;
}

/**
 * Routes.
 */
function dumitru_setup_routes() {
	$ns = 'dumitru/v1';
	register_rest_route(
		$ns,
		'/state',
		array(
			'methods'             => 'GET',
			'permission_callback' => 'dumitru_setup_permission',
			'callback'            => 'dumitru_setup_state',
		)
	);
	register_rest_route(
		$ns,
		'/elementor/(?P<id>\d+)',
		array(
			array(
				'methods'             => 'GET',
				'permission_callback' => 'dumitru_setup_permission',
				'callback'            => 'dumitru_setup_get_elementor',
			),
			array(
				'methods'             => 'POST',
				'permission_callback' => 'dumitru_setup_permission',
				'callback'            => 'dumitru_setup_set_elementor',
			),
		)
	);
	register_rest_route(
		$ns,
		'/languages',
		array(
			'methods'             => 'POST',
			'permission_callback' => 'dumitru_setup_permission',
			'callback'            => 'dumitru_setup_languages',
		)
	);
	register_rest_route(
		$ns,
		'/translation',
		array(
			'methods'             => 'POST',
			'permission_callback' => 'dumitru_setup_permission',
			'callback'            => 'dumitru_setup_translation',
		)
	);
	register_rest_route(
		$ns,
		'/strings',
		array(
			'methods'             => 'POST',
			'permission_callback' => 'dumitru_setup_permission',
			'callback'            => 'dumitru_setup_strings',
		)
	);
	register_rest_route(
		$ns,
		'/options',
		array(
			'methods'             => 'POST',
			'permission_callback' => 'dumitru_setup_permission',
			'callback'            => 'dumitru_setup_options',
		)
	);
	register_rest_route(
		$ns,
		'/newsletter',
		array(
			'methods'             => 'POST',
			'permission_callback' => 'dumitru_setup_permission',
			'callback'            => 'dumitru_setup_newsletter',
		)
	);
	register_rest_route(
		$ns,
		'/flush',
		array(
			'methods'             => 'POST',
			'permission_callback' => 'dumitru_setup_permission',
			'callback'            => 'dumitru_setup_flush',
		)
	);
}
add_action( 'rest_api_init', 'dumitru_setup_routes' );

/**
 * What is set up.
 *
 * @return array
 */
function dumitru_setup_state() {
	$languages = array();
	if ( function_exists( 'pll_languages_list' ) ) {
		$languages = pll_languages_list( array( 'fields' => 'locale' ) );
	}
	return array(
		'theme'          => DUMITRU_VERSION,
		'blog_public'    => (int) get_option( 'blog_public' ),
		'show_on_front'  => get_option( 'show_on_front' ),
		'page_on_front'  => (int) get_option( 'page_on_front' ),
		'page_for_posts' => (int) get_option( 'page_for_posts' ),
		'projects_page'  => dumitru_page_with_template( 'templates/projects.php' ),
		'languages'      => $languages,
		'polylang'       => defined( 'POLYLANG_VERSION' ) ? POLYLANG_VERSION : null,
		'elementor'      => defined( 'ELEMENTOR_VERSION' ) ? ELEMENTOR_VERSION : null,
		'newsletter'     => defined( 'NEWSLETTER_VERSION' ) ? NEWSLETTER_VERSION : null,
		'ga4'            => dumitru_ga4_id(),
	);
}

/**
 * A page's Elementor content.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function dumitru_setup_get_elementor( $request ) {
	$id = (int) $request['id'];
	if ( ! get_post( $id ) ) {
		return new WP_Error( 'dumitru_no_post', 'No such post.', array( 'status' => 404 ) );
	}
	$raw = get_post_meta( $id, '_elementor_data', true );
	return array(
		'id'        => $id,
		'edit_mode' => get_post_meta( $id, '_elementor_edit_mode', true ),
		'template'  => get_post_meta( $id, '_wp_page_template', true ),
		'data'      => is_string( $raw ) && '' !== $raw ? json_decode( $raw, true ) : array(),
	);
}

/**
 * Replaces a page's Elementor content (a list of elements, as Elementor saves
 * it) and clears Elementor's cached CSS so the next visit rebuilds it.
 *
 * @param WP_REST_Request $request Request: { data: [...] }.
 * @return array|WP_Error
 */
function dumitru_setup_set_elementor( $request ) {
	$id   = (int) $request['id'];
	$data = $request->get_param( 'data' );
	if ( ! get_post( $id ) || ! is_array( $data ) ) {
		return new WP_Error( 'dumitru_bad_request', 'A post and a list of elements are needed.', array( 'status' => 400 ) );
	}
	$json = wp_json_encode( array_values( $data ) );
	update_post_meta( $id, '_elementor_data', wp_slash( $json ) );
	update_post_meta( $id, '_elementor_edit_mode', 'builder' );
	if ( defined( 'ELEMENTOR_VERSION' ) ) {
		update_post_meta( $id, '_elementor_version', ELEMENTOR_VERSION );
	}
	delete_post_meta( $id, '_elementor_css' );
	delete_post_meta( $id, '_elementor_element_cache' );
	if ( class_exists( '\Elementor\Plugin' ) && isset( \Elementor\Plugin::$instance->files_manager ) ) {
		\Elementor\Plugin::$instance->files_manager->clear_cache();
	}
	clean_post_cache( $id );
	return array(
		'id'    => $id,
		'bytes' => strlen( $json ),
	);
}

/**
 * Adds Polylang languages that are missing (the first one listed is the
 * default when none exists yet).
 *
 * @param WP_REST_Request $request Request: { languages: [ {name, slug, locale, flag} ] }.
 * @return array|WP_Error
 */
function dumitru_setup_languages( $request ) {
	if ( ! function_exists( 'PLL' ) ) {
		return new WP_Error( 'dumitru_no_polylang', 'Polylang is not active.', array( 'status' => 409 ) );
	}
	$model    = PLL()->model;
	$existing = $model->get_languages_list( array( 'fields' => 'slug' ) );
	$added    = array();
	$order    = 0;
	foreach ( (array) $request->get_param( 'languages' ) as $lang ) {
		$order++;
		$slug = sanitize_key( isset( $lang['slug'] ) ? $lang['slug'] : '' );
		if ( '' === $slug || in_array( $slug, (array) $existing, true ) ) {
			continue;
		}
		$args = array(
			'name'       => sanitize_text_field( $lang['name'] ),
			'slug'       => $slug,
			'locale'     => sanitize_text_field( $lang['locale'] ),
			'rtl'        => false,
			'term_group' => $order,
			'flag'       => sanitize_key( isset( $lang['flag'] ) ? $lang['flag'] : '' ),
		);
		$result = isset( $model->languages ) && is_object( $model->languages ) && method_exists( $model->languages, 'add' )
			? $model->languages->add( $args )
			: $model->add_language( $args );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$added[] = $slug;
		$model->clean_languages_cache();
	}
	// Each language's home page at /it/ and /ro/, not /it/<page name>/
	// (Polylang: "The front page URL contains the language code").
	if ( PLL()->options instanceof \WP_Syntex\Polylang\Options\Options ) {
		PLL()->options->set( 'redirect_lang', true );
		PLL()->options->save();
	} else {
		$options                  = (array) get_option( 'polylang', array() );
		$options['redirect_lang'] = 1;
		update_option( 'polylang', $options );
	}
	$model->clean_languages_cache();
	// Content created before the languages has none: give it the default
	// (Polylang 3.4+ does every post and term itself; older versions per type).
	if ( version_compare( POLYLANG_VERSION, '3.4', '>=' ) ) {
		$model->set_language_in_mass();
	} elseif ( method_exists( $model, 'set_language_in_mass' ) && function_exists( 'pll_default_language' ) ) {
		$nolang = $model->get_objects_with_no_lang( 1000 );
		foreach ( array( 'post', 'term' ) as $type ) {
			if ( ! empty( $nolang[ $type . 's' ] ) ) {
				$model->set_language_in_mass( $type, $nolang[ $type . 's' ], pll_default_language() );
			}
		}
	}
	return array(
		'added'     => $added,
		'languages' => $model->get_languages_list( array( 'fields' => 'locale' ) ),
	);
}

/**
 * Creates (or updates) the translation of a page: same template and Elementor
 * content as the source, in another language, linked as its translation.
 * The texts are then changed with POST /elementor/{id}.
 *
 * @param WP_REST_Request $request Request: { source, lang, title, slug, data? }.
 * @return array|WP_Error
 */
function dumitru_setup_translation( $request ) {
	if ( ! function_exists( 'pll_set_post_language' ) ) {
		return new WP_Error( 'dumitru_no_polylang', 'Polylang is not active.', array( 'status' => 409 ) );
	}
	$source = get_post( (int) $request->get_param( 'source' ) );
	$lang   = sanitize_key( (string) $request->get_param( 'lang' ) );
	if ( ! $source || '' === $lang ) {
		return new WP_Error( 'dumitru_bad_request', 'source and lang are needed.', array( 'status' => 400 ) );
	}
	if ( ! pll_get_post_language( $source->ID ) ) {
		pll_set_post_language( $source->ID, pll_default_language() );
	}
	$translations = pll_get_post_translations( $source->ID );
	$id           = isset( $translations[ $lang ] ) ? (int) $translations[ $lang ] : 0;
	if ( ! $id ) {
		// A page left unlinked by an earlier run: reuse it rather than make a second one.
		$same = get_posts(
			array(
				'name'        => sanitize_title( (string) $request->get_param( 'slug' ) ),
				'post_type'   => $source->post_type,
				'post_status' => 'any',
				'lang'        => $lang,
				'numberposts' => 1,
				'fields'      => 'ids',
			)
		);
		$id = $same ? (int) $same[0] : 0;
	}
	$postarr      = array(
		'post_type'    => $source->post_type,
		'post_status'  => $source->post_status,
		'post_title'   => sanitize_text_field( (string) $request->get_param( 'title' ) ),
		'post_name'    => sanitize_title( (string) $request->get_param( 'slug' ) ),
		'post_content' => $source->post_content,
		'menu_order'   => $source->menu_order,
	);
	if ( $id ) {
		$postarr['ID'] = $id;
		$id            = wp_update_post( wp_slash( $postarr ), true );
	} else {
		$id = wp_insert_post( wp_slash( $postarr ), true );
	}
	if ( is_wp_error( $id ) ) {
		return $id;
	}
	foreach ( array( '_wp_page_template', '_elementor_edit_mode', '_elementor_template_type', '_elementor_version', '_elementor_page_settings' ) as $key ) {
		$value = get_post_meta( $source->ID, $key, true );
		if ( '' !== $value ) {
			update_post_meta( $id, $key, wp_slash( $value ) );
		}
	}
	$data = $request->get_param( 'data' );
	$json = is_array( $data ) ? wp_json_encode( array_values( $data ) ) : get_post_meta( $source->ID, '_elementor_data', true );
	if ( is_string( $json ) && '' !== $json ) {
		update_post_meta( $id, '_elementor_data', wp_slash( $json ) );
	}
	pll_set_post_language( $id, $lang );
	$translations[ $lang ] = $id;
	if ( ! isset( $translations[ pll_get_post_language( $source->ID ) ] ) ) {
		$translations[ pll_get_post_language( $source->ID ) ] = $source->ID;
	}
	pll_save_post_translations( $translations );
	delete_post_meta( $id, '_elementor_css' );
	delete_post_meta( $id, '_elementor_element_cache' );
	// Polylang keeps each language's front and posts page in its cached
	// language list: rebuild it, or /it/ would not find the Italian home page.
	PLL()->model->clean_languages_cache();
	return array(
		'id'           => $id,
		'url'          => get_permalink( $id ),
		'translations' => pll_get_post_translations( $source->ID ),
	);
}

/**
 * Polylang string translations (site title, tagline, …): { lang, strings: { original: translation } }.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function dumitru_setup_strings( $request ) {
	if ( ! class_exists( 'PLL_MO' ) || ! function_exists( 'PLL' ) ) {
		return new WP_Error( 'dumitru_no_polylang', 'Polylang is not active.', array( 'status' => 409 ) );
	}
	$language = PLL()->model->get_language( sanitize_key( (string) $request->get_param( 'lang' ) ) );
	if ( ! $language ) {
		return new WP_Error( 'dumitru_no_language', 'Unknown language.', array( 'status' => 400 ) );
	}
	$mo = new PLL_MO();
	$mo->import_from_db( $language );
	$count = 0;
	foreach ( (array) $request->get_param( 'strings' ) as $original => $translation ) {
		$mo->add_entry( $mo->make_entry( (string) $original, sanitize_text_field( (string) $translation ) ) );
		$count++;
	}
	$mo->export_to_db( $language );
	return array( 'saved' => $count );
}

/**
 * A few WordPress options: blog_public (indexing), page_on_front,
 * page_for_posts, show_on_front, permalink_structure, blogdescription.
 *
 * @param WP_REST_Request $request Request.
 * @return array
 */
function dumitru_setup_options( $request ) {
	$allowed = array(
		'blog_public'         => 'absint',
		'page_on_front'       => 'absint',
		'page_for_posts'      => 'absint',
		'show_on_front'       => 'sanitize_key',
		'permalink_structure' => 'sanitize_text_field',
		'blogdescription'     => 'sanitize_text_field',
	);
	$done = array();
	foreach ( $allowed as $key => $clean ) {
		$value = $request->get_param( $key );
		if ( null === $value ) {
			continue;
		}
		update_option( $key, call_user_func( $clean, $value ) );
		$done[ $key ] = get_option( $key );
	}
	if ( isset( $done['permalink_structure'] ) ) {
		flush_rewrite_rules( false );
	}
	if ( ( isset( $done['page_on_front'] ) || isset( $done['page_for_posts'] ) ) && function_exists( 'PLL' ) ) {
		PLL()->model->clean_languages_cache();
	}
	return $done;
}

/**
 * The Newsletter plugin's sign-up rules: double opt-in (a confirmation email
 * before anyone is added), a required consent checkbox linked to the privacy
 * page when one is published, and the sender's address and name.
 *
 * With "pages" ({ "en": id, "it": id, … }), each language's page carrying the
 * [newsletter] shortcode shows the plugin's messages ("check your email",
 * "confirmed", "unsubscribed") instead of the bare home page.
 *
 * @param WP_REST_Request $request Request: { sender_email, sender_name, pages? }.
 * @return array|WP_Error
 */
function dumitru_setup_newsletter( $request ) {
	if ( ! defined( 'NEWSLETTER_VERSION' ) ) {
		return new WP_Error( 'dumitru_no_newsletter', 'The Newsletter plugin is not active.', array( 'status' => 409 ) );
	}
	$privacy = (int) get_option( 'wp_page_for_privacy_policy' );
	// Set up over REST, so nobody needs the plugin's first-run wizard (and its
	// redirect would catch the first visitor's sign-up).
	delete_option( 'newsletter_show_welcome' );

	$subscription                   = (array) get_option( 'newsletter_subscription', array() );
	$subscription['noconfirmation'] = 0;
	update_option( 'newsletter_subscription', $subscription );

	$form                       = (array) get_option( 'newsletter_form', array() );
	$form['privacy_status']     = 1;
	$form['privacy_use_wp_url'] = $privacy && 'publish' === get_post_status( $privacy ) ? 1 : 0;
	update_option( 'newsletter_form', $form );

	$main  = (array) get_option( 'newsletter_main', array() );
	$email = sanitize_email( (string) $request->get_param( 'sender_email' ) );
	if ( '' !== $email ) {
		$main['sender_email'] = $email;
		$main['return_path']  = '';
		$main['reply_to']     = $email;
	}
	$name = sanitize_text_field( (string) $request->get_param( 'sender_name' ) );
	if ( '' !== $name ) {
		$main['sender_name'] = $name;
	}
	$pages = (array) $request->get_param( 'pages' );
	$default = function_exists( 'pll_default_language' ) ? pll_default_language() : '';
	foreach ( $pages as $lang => $page_id ) {
		$lang = sanitize_key( $lang );
		if ( ! $page_id || 'page' !== get_post_type( (int) $page_id ) ) {
			continue;
		}
		if ( $lang === $default || '' === $default ) {
			$main['page'] = (int) $page_id;
		} else {
			$per         = (array) get_option( 'newsletter_main_' . $lang, array() );
			$per['page'] = (int) $page_id;
			update_option( 'newsletter_main_' . $lang, $per );
		}
	}
	update_option( 'newsletter_main', $main );

	return array(
		'double_opt_in'    => true,
		'consent_checkbox' => true,
		'privacy_link'     => (bool) $form['privacy_use_wp_url'],
		'sender'           => isset( $main['sender_email'] ) ? $main['sender_email'] : '',
		'message_pages'    => $pages,
	);
}

/**
 * End of set-up: rebuild the address rules (Polylang's /it/ and /ro/
 * sitemaps and archives need them) and Elementor's generated files.
 * Called in its own request, once the languages exist.
 *
 * @return array
 */
function dumitru_setup_flush() {
	flush_rewrite_rules( false );
	if ( class_exists( '\Elementor\Plugin' ) && isset( \Elementor\Plugin::$instance->files_manager ) ) {
		\Elementor\Plugin::$instance->files_manager->clear_cache();
	}
	delete_post_meta_by_key( '_elementor_element_cache' );
	return array( 'flushed' => true );
}
