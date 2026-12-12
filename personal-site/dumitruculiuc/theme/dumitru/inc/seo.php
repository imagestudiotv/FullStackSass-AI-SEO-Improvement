<?php
/**
 * Search and sharing tags.
 *
 * WordPress itself provides the <title>, the canonical link on posts and
 * pages, and the sitemap at /wp-sitemap.xml. This adds a description,
 * Open Graph / X card tags and, on the home page, a Person record, but only
 * while no SEO plugin is active, so a site that installs Yoast (or Rank
 * Math, SEOPress, All in One SEO) never prints them twice.
 *
 * @package Dumitru
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Is a dedicated SEO plugin handling the tags?
 *
 * @return bool
 */
function dumitru_seo_plugin_active() {
	return defined( 'WPSEO_VERSION' ) || class_exists( 'RankMath' ) || defined( 'SEOPRESS_VERSION' ) || defined( 'AIOSEO_VERSION' );
}

/**
 * Description of the current view.
 *
 * @return string
 */
function dumitru_meta_description() {
	if ( is_front_page() ) {
		// The home page: its Intro widget's description (per language), else
		// the tagline (Settings → General).
		$intro = function_exists( 'dumitru_home_widget' ) ? dumitru_home_widget( 'dumitru-intro' ) : null;
		$text  = null !== $intro && '' !== dumitru_el_text( $intro, 'seo_description' ) ? dumitru_el_text( $intro, 'seo_description' ) : get_bloginfo( 'description' );
	} elseif ( is_singular() ) {
		$post = get_queried_object();
		$text = has_excerpt( $post ) ? get_the_excerpt( $post ) : wp_trim_words( wp_strip_all_tags( strip_shortcodes( $post->post_content ) ), 30, '…' );
	} elseif ( is_category() || is_tag() ) {
		$text = wp_strip_all_tags( term_description() );
	} else {
		$text = get_bloginfo( 'description' );
	}
	$text = trim( preg_replace( '/\s+/', ' ', html_entity_decode( (string) $text, ENT_QUOTES, 'UTF-8' ) ) );
	return mb_substr( $text, 0, 160 );
}

/**
 * Prints the tags.
 */
function dumitru_seo_tags() {
	if ( dumitru_seo_plugin_active() || is_404() ) {
		return;
	}

	$description = dumitru_meta_description();
	$title       = wp_get_document_title();
	$url         = is_singular() ? get_permalink() : ( is_front_page() ? home_url( '/' ) : '' );
	if ( '' === $url && ( is_home() || is_archive() ) ) {
		// The blog list (and its page 2, 3…) or an archive: its own address.
		$url = strtok( get_pagenum_link( max( 1, (int) get_query_var( 'paged' ) ), false ), '?' );
	}
	$image       = dumitru_image_versioned( 'portrait/og-1200x630.jpg' );
	$image_w     = 1200;
	$image_h     = 630;
	if ( is_singular() && has_post_thumbnail() ) {
		$src = wp_get_attachment_image_src( get_post_thumbnail_id(), 'dumitru-cover' );
		if ( $src ) {
			list( $image, $image_w, $image_h ) = $src;
		}
	}

	if ( '' !== $description ) {
		printf( '<meta name="description" content="%s">' . "\n", esc_attr( $description ) );
	}
	// WordPress prints the canonical itself when the home page is a static page.
	if ( is_front_page() && ! is_singular() && ! is_paged() ) {
		printf( '<link rel="canonical" href="%s">' . "\n", esc_url( home_url( '/' ) ) );
	} elseif ( ! is_singular() && '' !== $url ) {
		// WordPress prints none on the posts page and archives.
		printf( '<link rel="canonical" href="%s">' . "\n", esc_url( $url ) );
	}
	$og = array(
		'og:type'        => is_singular( 'post' ) ? 'article' : 'website',
		'og:site_name'   => get_bloginfo( 'name' ),
		'og:title'       => $title,
		'og:description' => $description,
		'og:url'         => $url,
		'og:image'       => $image,
		'og:image:width' => (string) $image_w,
		'og:image:height' => (string) $image_h,
		'og:locale'      => get_locale(),
	);
	foreach ( $og as $property => $content ) {
		if ( '' !== $content ) {
			printf( '<meta property="%s" content="%s">' . "\n", esc_attr( $property ), esc_attr( $content ) );
		}
	}
	if ( function_exists( 'pll_languages_list' ) ) {
		foreach ( pll_languages_list( array( 'fields' => 'locale' ) ) as $locale ) {
			if ( $locale !== get_locale() ) {
				printf( '<meta property="og:locale:alternate" content="%s">' . "\n", esc_attr( $locale ) );
			}
		}
	}
	if ( is_singular( 'post' ) ) {
		printf( '<meta property="article:published_time" content="%s">' . "\n", esc_attr( get_the_date( DATE_W3C ) ) );
		printf( '<meta property="article:modified_time" content="%s">' . "\n", esc_attr( get_the_modified_date( DATE_W3C ) ) );
	}
	echo '<meta name="twitter:card" content="summary_large_image">' . "\n";

	if ( is_front_page() ) {
		$same_as = wp_list_pluck( dumitru_social_links(), 'url' );
		$person  = array(
			'@context' => 'https://schema.org',
			'@type'    => 'Person',
			'name'     => dumitru_name(),
			'url'      => home_url( '/' ),
			'image'    => dumitru_image_versioned( 'portrait/portrait-640.jpg' ),
		);
		if ( $same_as ) {
			$person['sameAs'] = array_values( $same_as );
		}
		echo '<script type="application/ld+json">' . wp_json_encode( $person, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . "</script>\n";
	}

	if ( is_singular( 'post' ) ) {
		$article = array(
			'@context'         => 'https://schema.org',
			'@type'            => 'BlogPosting',
			'headline'         => wp_strip_all_tags( get_the_title() ),
			'description'      => $description,
			'datePublished'    => get_the_date( DATE_W3C ),
			'dateModified'     => get_the_modified_date( DATE_W3C ),
			'inLanguage'       => str_replace( '_', '-', get_locale() ),
			'mainEntityOfPage' => get_permalink(),
			'image'            => $image,
			'author'           => array(
				'@type' => 'Person',
				'name'  => dumitru_name(),
				'url'   => home_url( '/' ),
			),
		);
		echo '<script type="application/ld+json">' . wp_json_encode( $article, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . "</script>\n";
	}
}
add_action( 'wp_head', 'dumitru_seo_tags', 5 );

/**
 * The home page's title in search results: its Intro widget's "Page title
 * in Google" (per language), else WordPress's "Site title – Tagline".
 *
 * @param string $title Title so far (empty: let WordPress build it).
 * @return string
 */
function dumitru_front_title( $title ) {
	if ( ! is_front_page() || dumitru_seo_plugin_active() || ! function_exists( 'dumitru_home_widget' ) ) {
		return $title;
	}
	$intro = dumitru_home_widget( 'dumitru-intro' );
	$seo   = null !== $intro ? dumitru_el_text( $intro, 'seo_title' ) : '';
	return '' !== $seo ? $seo : $title;
}
add_filter( 'pre_get_document_title', 'dumitru_front_title' );

/**
 * WordPress adds its own canonical on singular views; the home page above.
 * Project pages are not public, so keep them out of the sitemap.
 *
 * @param array $post_types Post types in the sitemap.
 * @return array
 */
function dumitru_sitemap_post_types( $post_types ) {
	unset( $post_types['dumitru_project'] );
	return $post_types;
}
add_filter( 'wp_sitemaps_post_types', 'dumitru_sitemap_post_types' );

/**
 * The Newsletter plugin's message pages ("check your email", "confirmed"…),
 * in every language.
 *
 * @return int[]
 */
function dumitru_newsletter_page_ids() {
	$ids = array();
	foreach ( wp_load_alloptions() as $name => $value ) {
		if ( 'newsletter_main' === $name || 0 === strpos( $name, 'newsletter_main_' ) ) {
			$value = maybe_unserialize( $value );
			if ( is_array( $value ) && ! empty( $value['page'] ) ) {
				$ids[] = (int) $value['page'];
			}
		}
	}
	return array_values( array_unique( $ids ) );
}

/**
 * Message pages are not content: keep them out of search results and the sitemap.
 *
 * @param array $robots Robots directives.
 * @return array
 */
function dumitru_newsletter_page_noindex( $robots ) {
	$ids = dumitru_newsletter_page_ids();
	if ( $ids && is_page( $ids ) ) {
		$robots['noindex'] = true;
	}
	return $robots;
}
add_filter( 'wp_robots', 'dumitru_newsletter_page_noindex' );

/**
 * Sitemap: no message pages.
 *
 * @param array  $args      Query arguments.
 * @param string $post_type Post type.
 * @return array
 */
function dumitru_sitemap_skip_pages( $args, $post_type ) {
	if ( 'page' === $post_type ) {
		$args['post__not_in'] = array_merge( isset( $args['post__not_in'] ) ? (array) $args['post__not_in'] : array(), dumitru_newsletter_page_ids() );
	}
	return $args;
}
add_filter( 'wp_sitemaps_posts_query_args', 'dumitru_sitemap_skip_pages', 10, 2 );

/**
 * No user sitemap: it would publish the administrator's login name.
 *
 * @param WP_Sitemaps_Provider|false $provider Provider.
 * @param string                     $name     Provider name.
 * @return WP_Sitemaps_Provider|false
 */
function dumitru_sitemap_no_users( $provider, $name ) {
	return 'users' === $name ? false : $provider;
}
add_filter( 'wp_sitemaps_add_provider', 'dumitru_sitemap_no_users', 10, 2 );
