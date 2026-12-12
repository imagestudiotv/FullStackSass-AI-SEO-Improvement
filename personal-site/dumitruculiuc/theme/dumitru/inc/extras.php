<?php
/**
 * Site-wide extras (theme 1.4.0):
 * - the favicon (Daniel's face) while no Site Icon is set, and his portrait
 *   as his avatar (1.4.8), and the site root's /favicon.ico kept in step (1.4.9);
 * - languages through Polylang when it is active (switcher, translated
 *   pages, the blog and projects pages in the visitor's language);
 * - Google Analytics 4 (Google's standard tag, in the page head);
 * - the newsletter band's settings from the home page's Newsletter widget.
 *
 * @package Dumitru
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/*
 * Favicon.
 */

/**
 * Theme favicons, printed while no Site Icon is chosen in
 * Appearance → Customize → Site Identity (WordPress prints that one itself).
 */
function dumitru_favicon_links() {
	if ( has_site_icon() ) {
		return;
	}
	// Stamped with each file's own hash (1.4.8): a new face gets a new address,
	// so neither the host's week-long image cache nor the browser keeps the old one.
	printf( '<link rel="icon" href="%s" sizes="48x48">' . "\n", esc_url( dumitru_image_versioned( 'favicon/favicon.ico' ) ) );
	printf( '<link rel="icon" href="%s" type="image/png" sizes="32x32">' . "\n", esc_url( dumitru_image_versioned( 'favicon/favicon-32.png' ) ) );
	printf( '<link rel="icon" href="%s" type="image/png" sizes="192x192">' . "\n", esc_url( dumitru_image_versioned( 'favicon/icon-192.png' ) ) );
	printf( '<link rel="apple-touch-icon" href="%s">' . "\n", esc_url( dumitru_image_versioned( 'favicon/apple-touch-icon.png' ) ) );
}
add_action( 'wp_head', 'dumitru_favicon_links', 2 );

/**
 * Browsers ask for /favicon.ico on their own: send the theme's while no Site
 * Icon is set (WordPress handles it when one is).
 */
function dumitru_do_favicon() {
	if ( has_site_icon() ) {
		return;
	}
	wp_safe_redirect( dumitru_image_versioned( 'favicon/favicon.ico' ), 302 );
	exit;
}
add_action( 'do_favicon', 'dumitru_do_favicon', 1 );

/**
 * SHA-256 of every favicon.ico the theme shipped before the current one. A
 * file in the site's main folder with one of these is ours to replace.
 *
 * @return string[]
 */
function dumitru_root_favicon_known() {
	return array(
		'44faa434ef045cc48991521dadeb61b9b7ebfa42f16e9eef8bffe2fe632574cc', // 1.4.0 – 1.4.7 (old photo).
	);
}

/**
 * Keeps the site root's own /favicon.ico in step with the theme's (1.4.9).
 *
 * The web server answers /favicon.ico from a file in the site's main folder
 * before WordPress sees the request, so dumitru_do_favicon() never runs while
 * that file exists. A copy of the 1.4.0 icon was put there on 2026-11-18 (Google
 * showed the host's icon) and kept the old face after 1.4.8.
 *
 * Runs once per theme version, on an administrator's first wp-admin visit.
 * It writes the file only when it is missing or is one of the theme's own
 * earlier icons, never an icon someone else put there, and only where
 * WordPress may write files directly. Otherwise nothing changes.
 */
function dumitru_sync_root_favicon() {
	if ( get_option( 'dumitru_root_favicon' ) === DUMITRU_VERSION || wp_doing_ajax() || ! current_user_can( 'manage_options' ) ) {
		return;
	}
	update_option( 'dumitru_root_favicon', DUMITRU_VERSION, false );
	if ( has_site_icon() ) {
		return;
	}
	if ( ! function_exists( 'get_home_path' ) ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
	}
	$src  = get_template_directory() . '/assets/images/favicon/favicon.ico';
	$dest = trailingslashit( get_home_path() ) . 'favicon.ico';
	if ( ! is_readable( $src ) || 'direct' !== get_filesystem_method( array(), dirname( $dest ) ) ) {
		return;
	}
	$new = hash_file( 'sha256', $src );
	if ( file_exists( $dest ) ) {
		$old = hash_file( 'sha256', $dest );
		if ( $old === $new || ! in_array( $old, dumitru_root_favicon_known(), true ) ) {
			return;
		}
	}
	// Copy beside it, check, then swap in one step: a visitor never gets half a file.
	$tmp = $dest . '.dumitru-new';
	if ( @copy( $src, $tmp ) && hash_file( 'sha256', $tmp ) === $new && @rename( $tmp, $dest ) ) { // phpcs:ignore WordPress.PHP.NoSilencedErrors, WordPress.WP.AlternativeFunctions
		return;
	}
	if ( file_exists( $tmp ) ) {
		@unlink( $tmp ); // phpcs:ignore WordPress.PHP.NoSilencedErrors, WordPress.WP.AlternativeFunctions
	}
}
add_action( 'admin_init', 'dumitru_sync_root_favicon' );

/*
 * Author photo (1.4.8).
 */

/**
 * The site owner's user: the one whose display name is the site's name
 * ("Dumitru Culiuc"), the name the byline shows.
 *
 * @return int User ID or 0.
 */
function dumitru_owner_user_id() {
	static $id = null;
	if ( null === $id ) {
		$name = dumitru_name();
		$ids  = '' === $name ? array() : get_users(
			array(
				'search'         => $name, // no "*": an exact match.
				'search_columns' => array( 'display_name' ),
				'number'         => 1,
				'fields'         => 'ID',
			)
		);
		$id = $ids ? (int) $ids[0] : 0;
	}
	return $id;
}

/**
 * The user behind get_avatar()'s argument.
 *
 * @param mixed $who User ID, email, WP_User, WP_Post or WP_Comment.
 * @return int User ID or 0.
 */
function dumitru_avatar_user_id( $who ) {
	if ( is_numeric( $who ) ) {
		return (int) $who;
	}
	if ( $who instanceof WP_User ) {
		return (int) $who->ID;
	}
	if ( $who instanceof WP_Post ) {
		return (int) $who->post_author;
	}
	if ( $who instanceof WP_Comment ) {
		return (int) $who->user_id;
	}
	if ( is_string( $who ) && is_email( $who ) ) {
		$user = get_user_by( 'email', $who );
		return $user ? (int) $user->ID : 0;
	}
	return 0;
}

/**
 * Dumitru's avatar (post byline, his comments) is the site's own portrait,
 * the one in the header, not the Gravatar of his account's email, which
 * still showed an old photo (Daniel, 2026-12-11). Other users keep theirs.
 *
 * @param array $args Avatar data.
 * @param mixed $who  User ID, email, WP_User, WP_Post or WP_Comment.
 * @return array
 */
function dumitru_owner_avatar( $args, $who ) {
	$owner = dumitru_owner_user_id();
	if ( $owner && dumitru_avatar_user_id( $who ) === $owner ) {
		$args['url']          = dumitru_image_versioned( 'portrait/portrait-320.webp' );
		$args['found_avatar'] = true;
	}
	return $args;
}
add_filter( 'pre_get_avatar_data', 'dumitru_owner_avatar', 10, 2 );

/*
 * Languages (Polylang).
 */

/**
 * Is Polylang active?
 *
 * @return bool
 */
function dumitru_has_languages() {
	return function_exists( 'pll_current_language' ) && function_exists( 'pll_get_post' );
}

/**
 * A page in the visitor's language, when it has been translated.
 *
 * @param int $page_id Page ID (any language).
 * @return int
 */
function dumitru_translated( $page_id ) {
	if ( $page_id && dumitru_has_languages() ) {
		$translated = pll_get_post( $page_id );
		if ( $translated ) {
			return (int) $translated;
		}
	}
	return (int) $page_id;
}

/**
 * The first published page using a page template (in the visitor's language).
 *
 * @param string $template Template file, e.g. templates/projects.php.
 * @return int Page ID or 0.
 */
function dumitru_page_with_template( $template ) {
	$pages = get_posts(
		array(
			'post_type'      => 'page',
			'post_status'    => 'publish',
			'meta_key'       => '_wp_page_template', // phpcs:ignore WordPress.DB.SlowDBQuery -- one small lookup.
			'meta_value'     => $template, // phpcs:ignore WordPress.DB.SlowDBQuery
			'posts_per_page' => 20,
			'fields'         => 'ids',
			'lang'           => '', // all languages (Polylang)
		)
	);
	if ( ! $pages ) {
		return 0;
	}
	if ( dumitru_has_languages() ) {
		$current = pll_current_language();
		foreach ( $pages as $id ) {
			if ( function_exists( 'pll_get_post_language' ) && pll_get_post_language( $id ) === $current ) {
				return (int) $id;
			}
		}
		return dumitru_translated( (int) $pages[0] );
	}
	return (int) $pages[0];
}

/**
 * Address of the projects page (template "Projects page"), else /projects/.
 *
 * @return string
 */
function dumitru_projects_url() {
	$id = dumitru_page_with_template( 'templates/projects.php' );
	return $id ? get_permalink( $id ) : home_url( '/projects/' );
}

/**
 * Language links for the header: the current page in each language that has
 * it, else that language's home page.
 *
 * @return array[] Each: slug, name, url, current.
 */
function dumitru_language_links() {
	if ( ! function_exists( 'pll_the_languages' ) ) {
		return array();
	}
	$raw = pll_the_languages(
		array(
			'raw'           => 1,
			'hide_if_empty' => 0,
			'force_home'    => 0,
		)
	);
	$out = array();
	foreach ( (array) $raw as $lang ) {
		$out[] = array(
			'slug'    => $lang['slug'],
			'name'    => $lang['name'],
			'url'     => ! empty( $lang['no_translation'] ) && function_exists( 'pll_home_url' ) ? pll_home_url( $lang['slug'] ) : $lang['url'],
			'current' => ! empty( $lang['current_lang'] ),
		);
	}
	return count( $out ) > 1 ? $out : array();
}

/**
 * The language switcher in the header.
 */
function dumitru_language_switcher() {
	$links = dumitru_language_links();
	if ( ! $links ) {
		return;
	}
	echo '<nav class="langs" aria-label="' . esc_attr__( 'Language', 'dumitru' ) . '"><ul>';
	foreach ( $links as $link ) {
		printf(
			'<li><a href="%1$s" hreflang="%2$s" lang="%2$s"%3$s title="%4$s">%5$s</a></li>',
			esc_url( $link['url'] ),
			esc_attr( $link['slug'] ),
			$link['current'] ? ' aria-current="true" class="is-current"' : '',
			esc_attr( $link['name'] ),
			esc_html( strtoupper( $link['slug'] ) )
		);
	}
	echo '</ul></nav>';
}

/*
 * Newsletter (home page "Newsletter" widget, else the Customizer).
 */

/**
 * The newsletter band's texts and form.
 *
 * @return array|null title, text, note, shortcode; null when switched off.
 */
function dumitru_newsletter_settings() {
	$widget = function_exists( 'dumitru_home_widget' ) ? dumitru_home_widget( 'dumitru-newsletter' ) : null;
	if ( null !== $widget ) {
		$shortcode = dumitru_sanitize_shortcode( dumitru_el_text( $widget, 'shortcode' ) );
		if ( '' === $shortcode || 'yes' !== dumitru_el_text( $widget, 'enabled' ) ) {
			return null;
		}
		return array(
			'kicker'    => dumitru_el_text( $widget, 'kicker' ),
			'title'     => dumitru_el_text( $widget, 'title' ),
			'text'      => dumitru_el_text( $widget, 'text' ),
			'note'      => dumitru_el_text( $widget, 'note' ),
			'shortcode' => $shortcode,
		);
	}
	if ( ! dumitru_newsletter_enabled() || '' === dumitru_mod( 'newsletter_band_title' ) ) {
		return null;
	}
	return array(
		'kicker'    => '',
		'title'     => dumitru_mod( 'newsletter_band_title' ),
		'text'      => dumitru_mod( 'newsletter_band_text' ),
		'note'      => '',
		'shortcode' => dumitru_mod( 'newsletter_shortcode' ),
	);
}

/**
 * The newsletter plugin's form for a shortcode, or '' when it renders nothing
 * (plugin missing or wrong shortcode): never a form that goes nowhere.
 *
 * @param string $shortcode A single shortcode.
 * @param string $context   band | hero | pitch.
 * @return string
 */
function dumitru_render_newsletter( $shortcode, $context ) {
	$tag = preg_match( '/^\[([a-zA-Z0-9_-]+)/', $shortcode, $m ) ? $m[1] : '';
	if ( '' === $tag || ! shortcode_exists( $tag ) ) {
		return '';
	}
	$html = do_shortcode( $shortcode );
	if ( false === stripos( $html, '<form' ) ) {
		return '';
	}
	return '<div class="newsletter newsletter--' . esc_attr( $context ) . '">' . $html . '</div>';
}

/*
 * Google Analytics 4.
 */

/**
 * The GA4 measurement ID (Settings → General, or the REST setting
 * dumitru_ga4_id), e.g. G-ABC123XYZ.
 *
 * @return string
 */
function dumitru_ga4_id() {
	$id = strtoupper( trim( (string) get_option( 'dumitru_ga4_id', '' ) ) );
	return preg_match( '/^G-[A-Z0-9]{4,20}$/', $id ) ? $id : '';
}

/**
 * Registers the settings this theme reads (also editable over the REST API
 * by administrators: /wp-json/wp/v2/settings).
 */
function dumitru_register_settings() {
	register_setting(
		'general',
		'dumitru_ga4_id',
		array(
			'type'              => 'string',
			'description'       => __( 'Google Analytics 4 measurement ID (G-…), loaded on every page for visitors who are not logged in.', 'dumitru' ),
			'sanitize_callback' => function ( $value ) {
				$value = strtoupper( trim( (string) $value ) );
				return preg_match( '/^G-[A-Z0-9]{4,20}$/', $value ) ? $value : '';
			},
			'show_in_rest'      => true,
			'default'           => '',
		)
	);
	register_setting(
		'general',
		'dumitru_gsc_verification',
		array(
			'type'              => 'string',
			'description'       => __( 'Google Search Console "HTML tag" verification code.', 'dumitru' ),
			'sanitize_callback' => 'dumitru_sanitize_gsc_verification',
			'show_in_rest'      => true,
			'default'           => '',
		)
	);
	register_setting(
		'general',
		'dumitru_setup_api',
		array(
			'type'         => 'boolean',
			'description'  => __( 'Temporarily allows the theme\'s administrator setup endpoints (/wp-json/dumitru/v1/…). Switch off after setup.', 'dumitru' ),
			'show_in_rest' => true,
			'default'      => false,
		)
	);
}
add_action( 'init', 'dumitru_register_settings' );
add_action( 'rest_api_init', 'dumitru_register_settings' );

/**
 * Settings → General: the GA4 field.
 */
function dumitru_settings_fields() {
	add_settings_field(
		'dumitru_ga4_id',
		__( 'Google Analytics 4 ID', 'dumitru' ),
		function () {
			printf(
				'<input type="text" class="regular-text" name="dumitru_ga4_id" value="%s" placeholder="G-XXXXXXXXXX"><p class="description">%s</p>',
				esc_attr( get_option( 'dumitru_ga4_id', '' ) ),
				esc_html__( 'Google\'s tag goes in the head of every page for visitors who are not logged in (you are not counted while logged in). Empty: no analytics.', 'dumitru' )
			);
		},
		'general'
	);
	add_settings_field(
		'dumitru_gsc_verification',
		__( 'Google Search Console verification', 'dumitru' ),
		function () {
			printf(
				'<input type="text" class="regular-text" name="dumitru_gsc_verification" value="%s" placeholder="&lt;meta name=&quot;google-site-verification&quot; content=&quot;…&quot; /&gt;"><p class="description">%s</p>',
				esc_attr( get_option( 'dumitru_gsc_verification', '' ) ),
				esc_html__( 'Search Console → Add property → URL prefix → HTML tag: paste the whole tag (or just its code) here, save, then click Verify there. Keep it after verifying.', 'dumitru' )
			);
		},
		'general'
	);
}
add_action( 'admin_init', 'dumitru_settings_fields' );

/**
 * Keeps only the code of a Search Console "HTML tag": the whole
 * <meta name="google-site-verification" content="…"> or the code alone.
 *
 * @param mixed $value What was pasted.
 * @return string
 */
function dumitru_sanitize_gsc_verification( $value ) {
	$value = trim( (string) $value );
	if ( preg_match( '/content\s*=\s*["\']([^"\']*)["\']/i', $value, $m ) ) {
		$value = trim( $m[1] );
	}
	return preg_match( '/^[A-Za-z0-9_-]{10,100}$/', $value ) ? $value : '';
}

/**
 * The Search Console verification tag, on the home page (where Google
 * looks for it), always in the page itself and not behind the cookie banner.
 */
function dumitru_gsc_meta() {
	$code = dumitru_sanitize_gsc_verification( get_option( 'dumitru_gsc_verification', '' ) );
	if ( '' !== $code && is_front_page() && dumitru_is_production() ) {
		printf( '<meta name="google-site-verification" content="%s" />' . "\n", esc_attr( $code ) );
	}
}
add_action( 'wp_head', 'dumitru_gsc_meta', 1 );

/**
 * GA4: Google's standard tag, unchanged, in the head of every page, so
 * Search Console can also verify the site through Google Analytics. Owner's
 * choice (2026-11-18): no cookie banner. Not for logged-in editors, previews
 * or the Elementor editor, and never on a non-production address.
 */
function dumitru_analytics() {
	$id = dumitru_ga4_id();
	if ( '' === $id || is_user_logged_in() || is_preview() || ! dumitru_is_production() || ( function_exists( 'dumitru_is_elementor_editor' ) && dumitru_is_elementor_editor() ) ) {
		return;
	}
	?>
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=<?php echo esc_attr( $id ); ?>"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());

  gtag('config', '<?php echo esc_js( $id ); ?>');
</script>
	<?php
}
add_action( 'wp_head', 'dumitru_analytics', 2 );

/**
 * Is this the live site? Search engines and analytics only there: a copy on
 * another address (staging, local test) gets noindex and no tracking.
 *
 * @return bool
 */
function dumitru_is_production() {
	$host = wp_parse_url( home_url(), PHP_URL_HOST );
	$live = apply_filters( 'dumitru_production_host', 'dumitruculiuc.com' );
	return $host === $live || 'www.' . $live === $host;
}

/**
 * Not the live address: ask search engines not to index it.
 *
 * @param array $robots Robots directives.
 * @return array
 */
function dumitru_staging_noindex( $robots ) {
	if ( ! dumitru_is_production() ) {
		$robots['noindex']  = true;
		$robots['nofollow'] = true;
	}
	return $robots;
}
add_filter( 'wp_robots', 'dumitru_staging_noindex' );

/*
 * Footer social icons: simple marks drawn for the knobs (not the networks'
 * logo files), in the knob's ink colour.
 */

/**
 * @param string $key Network key (dumitru_social_networks()), or "other".
 * @return string SVG.
 */
function dumitru_social_icon( $key ) {
	$paths = array(
		'x'         => '<path d="M5 5l14 14M19 5L5 19" stroke-width="2.2"/>',
		'linkedin'  => '<path d="M6.5 10v7.5M6.5 6.6v.1M10.5 17.5V10m0 3.3c0-2 1.3-3.3 3-3.3s3 1.1 3 3.3v4.2" stroke-width="2.2"/>',
		'instagram' => '<rect x="4.5" y="4.5" width="15" height="15" rx="4.5" stroke-width="2"/><circle cx="12" cy="12" r="3.6" stroke-width="2"/><path d="M16.9 7.1v.1" stroke-width="2.4"/>',
		'github'    => '<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.2 6l-2.4 12" stroke-width="2"/>',
		'youtube'   => '<rect x="3.5" y="6" width="17" height="12" rx="3.5" stroke-width="2"/><path d="M10.5 9.6v4.8l4-2.4z" fill="currentColor" stroke-width="1.2"/>',
		'facebook'  => '<path d="M13.5 20v-7.5h2.6M13.5 20V9.6c0-1.7.9-2.6 2.6-2.6H17M10.6 12.5h5.5" stroke-width="2.2"/>',
		'tiktok'    => '<path d="M13 4.5v10.2a3.3 3.3 0 1 1-3.3-3.3M13 4.5c.4 2.3 1.9 3.8 4.5 4" stroke-width="2.2"/>',
		'threads'   => '<path d="M15.6 11.3c-.4-2.6-2-3.8-4-3.8-2.3 0-3.7 1.6-3.7 4.5s1.6 4.6 4 4.6c2.3 0 3.6-1.3 3.6-3 0-2.5-3.3-2.9-4.8-1.9" stroke-width="2"/>',
		'bluesky'   => '<path d="M12 11.5C10.5 8.3 7.6 6 5.5 6c-.9 0-1 1.6-.6 3.4.5 2 2.3 3 4.6 2.8-2.6.6-3.2 2.4-1.5 3.9 2 1.7 3.4-.6 4-2.4.6 1.8 2 4.1 4 2.4 1.7-1.5 1.1-3.3-1.5-3.9 2.3.2 4.1-.8 4.6-2.8.4-1.8.3-3.4-.6-3.4-2.1 0-5 2.3-6.5 5.5z" stroke-width="1.6"/>',
		'medium'    => '<circle cx="8.5" cy="12" r="4.5" stroke-width="2"/><ellipse cx="16" cy="12" rx="2" ry="4.3" stroke-width="2"/><path d="M20 8v8" stroke-width="2"/>',
	);
	$path = isset( $paths[ $key ] ) ? $paths[ $key ] : '<path d="M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.5 6.8M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3" stroke-width="2"/>';
	return '<svg class="knob__icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' . $path . '</svg>';
}

/**
 * The Newsletter plugin sends the next admin request after its activation or
 * an upgrade to its set-up wizard, and a visitor's sign-up (sent to
 * admin-ajax.php) counts as one: that visitor would land on the login page
 * and not be subscribed. Clear the flag on such requests, before the plugin
 * looks at it; administrators still find the wizard under Newsletter.
 */
function dumitru_newsletter_keep_signups() {
	if ( wp_doing_ajax() && get_option( 'newsletter_show_welcome' ) ) {
		delete_option( 'newsletter_show_welcome' );
	}
}
add_action( 'admin_init', 'dumitru_newsletter_keep_signups', 1 );
