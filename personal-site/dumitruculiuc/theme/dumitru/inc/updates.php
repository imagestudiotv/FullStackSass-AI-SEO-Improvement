<?php
/**
 * The "Updates" category (theme 1.4.4, Daniel's ticket of 2026-12-02).
 *
 * - Posts in it are listed after every other post: on the blog page, the
 *   category, tag, date and author lists and in search. The home page's Blog
 *   section stays newest first, whatever the category (owner's choice).
 * - Posts RepGet publishes go into it by themselves, once, in their own
 *   language; after that their categories are the site owner's.
 * - Its chip comes last above the blog list.
 *
 * The category is "Updates" / "Aggiornamenti" / "Noutăți" (one per Polylang
 * language, linked as translations), made on first need.
 *
 * @package Dumitru
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Post meta RepGet's connector puts on each post it writes. */
const DUMITRU_REPGET_META = '_repget_article_id';

/** Post meta set once a RepGet post has been filed under Updates. */
const DUMITRU_UPDATES_FILED = '_dumitru_updates_filed';

/**
 * The category's name and slug per language, keyed by Polylang language slug
 * ('' without Polylang). Unknown languages get the English name.
 *
 * @return array
 */
function dumitru_updates_names() {
	$by_locale = array(
		'it_IT' => array( 'Aggiornamenti', 'aggiornamenti' ),
		'ro_RO' => array( 'Noutăți', 'noutati' ),
	);
	if ( ! function_exists( 'pll_languages_list' ) ) {
		return array( '' => array( 'Updates', 'updates' ) );
	}
	$names   = array();
	$slugs   = pll_languages_list( array( 'fields' => 'slug' ) );
	$locales = pll_languages_list( array( 'fields' => 'locale' ) );
	$default = function_exists( 'pll_default_language' ) ? pll_default_language() : '';
	foreach ( $slugs as $i => $lang ) {
		$locale = isset( $locales[ $i ] ) ? $locales[ $i ] : '';
		if ( isset( $by_locale[ $locale ] ) ) {
			$names[ $lang ] = $by_locale[ $locale ];
		} elseif ( $lang === $default ) {
			$names[ $lang ] = array( 'Updates', 'updates' );
		} else {
			$names[ $lang ] = array( 'Updates', 'updates-' . $lang );
		}
	}
	return $names ? $names : array( '' => array( 'Updates', 'updates' ) );
}

/**
 * The Updates category's term ids, keyed like dumitru_updates_names().
 *
 * @param bool $create Make the missing ones (and link them as translations).
 * @return int[]
 */
function dumitru_updates_terms( $create = false ) {
	static $cache = null;
	if ( null !== $cache && ! $create ) {
		return $cache;
	}
	$names = dumitru_updates_names();
	$found = get_terms(
		array(
			'taxonomy'   => 'category',
			'slug'       => array_values( array_column( $names, 1 ) ),
			'hide_empty' => false,
			'lang'       => '', // Every language, not only the current one.
		)
	);
	$by_slug = array();
	if ( ! is_wp_error( $found ) ) {
		foreach ( $found as $term ) {
			$by_slug[ $term->slug ] = (int) $term->term_id;
		}
	}
	$ids   = array();
	$added = false;
	foreach ( $names as $lang => $name ) {
		if ( isset( $by_slug[ $name[1] ] ) ) {
			$ids[ $lang ] = $by_slug[ $name[1] ];
		} elseif ( $create ) {
			$made = wp_insert_term( $name[0], 'category', array( 'slug' => $name[1] ) );
			if ( ! is_wp_error( $made ) ) {
				$ids[ $lang ] = (int) $made['term_id'];
				$added        = true;
				if ( '' !== $lang && function_exists( 'pll_set_term_language' ) ) {
					pll_set_term_language( $ids[ $lang ], $lang );
				}
			}
		}
	}
	if ( $added && count( $ids ) > 1 && function_exists( 'pll_save_term_translations' ) ) {
		pll_save_term_translations( $ids );
	}
	$cache = $ids;
	return $ids;
}

/** Make the category once the theme is updated, so Daniel sees it in Posts → Categories. */
function dumitru_updates_install() {
	if ( get_option( 'dumitru_updates_installed' ) === DUMITRU_VERSION || ! current_user_can( 'manage_categories' ) ) {
		return;
	}
	dumitru_updates_terms( true );
	update_option( 'dumitru_updates_installed', DUMITRU_VERSION );
}
add_action( 'admin_init', 'dumitru_updates_install' );

/**
 * Whether a category (term id) is one of the Updates categories.
 *
 * @param int $term_id Category id.
 * @return bool
 */
function dumitru_is_updates_term( $term_id ) {
	return in_array( (int) $term_id, dumitru_updates_terms(), true );
}

/*
 * Updates after every other post in the lists.
 */

/**
 * Orders the main post lists: posts not in Updates first, then the Updates
 * posts, each newest first (or by relevance in search). Done in SQL, so the
 * pages that follow keep the same order.
 *
 * @param array    $clauses The query's SQL parts.
 * @param WP_Query $query   The query.
 * @return array
 */
function dumitru_updates_last( $clauses, $query ) {
	if ( is_admin() || ! $query->is_main_query() || $query->is_feed() || $query->is_singular() ) {
		return $clauses;
	}
	if ( ! ( $query->is_home() || $query->is_archive() || $query->is_search() ) ) {
		return $clauses;
	}
	// The Updates list itself is all updates: plain newest first.
	if ( $query->is_category() && dumitru_is_updates_term( $query->get_queried_object_id() ) ) {
		return $clauses;
	}
	$tt = array();
	foreach ( dumitru_updates_terms() as $term_id ) {
		$term = get_term( $term_id, 'category' );
		if ( $term instanceof WP_Term ) {
			$tt[] = (int) $term->term_taxonomy_id;
		}
	}
	if ( ! $tt ) {
		return $clauses;
	}
	global $wpdb;
	$clauses['join']   .= " LEFT JOIN (SELECT DISTINCT object_id FROM {$wpdb->term_relationships} WHERE term_taxonomy_id IN (" . implode( ',', $tt ) . ")) AS dumitru_updates ON dumitru_updates.object_id = {$wpdb->posts}.ID";
	$clauses['orderby'] = 'dumitru_updates.object_id IS NOT NULL ASC' . ( '' !== trim( (string) $clauses['orderby'] ) ? ', ' . $clauses['orderby'] : '' );
	return $clauses;
}
add_filter( 'posts_clauses', 'dumitru_updates_last', 20, 2 );

/**
 * Categories for the chips above the blog list, Updates last.
 *
 * @param WP_Term[] $categories Categories.
 * @return WP_Term[]
 */
function dumitru_updates_chip_order( $categories ) {
	$rest    = array();
	$updates = array();
	foreach ( (array) $categories as $category ) {
		if ( dumitru_is_updates_term( $category->term_id ) ) {
			$updates[] = $category;
		} else {
			$rest[] = $category;
		}
	}
	return array_merge( $rest, $updates );
}

/*
 * RepGet's posts go into Updates.
 */

/**
 * Remembers a post RepGet may have written; it is filed at the end of the
 * request, after the connector has set its language, translation group and
 * categories.
 *
 * @param int $post_id Post id.
 */
function dumitru_updates_queue( $post_id ) {
	static $hooked = false;
	$GLOBALS['dumitru_updates_queue'][ (int) $post_id ] = true;
	if ( ! $hooked ) {
		$hooked = true;
		add_action( 'shutdown', 'dumitru_updates_file_queued', 0 );
	}
}

/**
 * Queues a post when RepGet's article id is added to it.
 *
 * @param int    $meta_id   Meta id.
 * @param int    $object_id Post id.
 * @param string $meta_key  Meta key.
 */
function dumitru_updates_on_meta( $meta_id, $object_id, $meta_key ) {
	if ( DUMITRU_REPGET_META === $meta_key ) {
		dumitru_updates_queue( $object_id );
	}
}
add_action( 'added_post_meta', 'dumitru_updates_on_meta', 10, 3 );

/**
 * Queues a saved post that carries RepGet's article id.
 *
 * @param int     $post_id Post id.
 * @param WP_Post $post    Post.
 */
function dumitru_updates_on_save( $post_id, $post ) {
	if ( 'post' === $post->post_type && '' !== (string) get_post_meta( $post_id, DUMITRU_REPGET_META, true ) ) {
		dumitru_updates_queue( $post_id );
	}
}
add_action( 'wp_after_insert_post', 'dumitru_updates_on_save', 10, 2 );

/** Files the queued posts. */
function dumitru_updates_file_queued() {
	$queued = isset( $GLOBALS['dumitru_updates_queue'] ) ? array_keys( $GLOBALS['dumitru_updates_queue'] ) : array();
	$GLOBALS['dumitru_updates_queue'] = array();
	foreach ( $queued as $post_id ) {
		dumitru_updates_file( $post_id );
	}
}

/**
 * Puts a RepGet post into Updates in its language, once. A post with no
 * language gets the site's default one, so it is not missing from the blog.
 * Uncategorized is taken off; any other category stays.
 *
 * @param int $post_id Post id.
 * @return bool Whether it was filed now.
 */
function dumitru_updates_file( $post_id ) {
	$post = get_post( $post_id );
	if ( ! $post || 'post' !== $post->post_type || get_post_meta( $post_id, DUMITRU_UPDATES_FILED, true ) ) {
		return false;
	}
	if ( '' === (string) get_post_meta( $post_id, DUMITRU_REPGET_META, true ) ) {
		return false;
	}
	$lang = '';
	if ( function_exists( 'pll_get_post_language' ) ) {
		$lang = (string) pll_get_post_language( $post_id );
		if ( '' === $lang && function_exists( 'pll_default_language' ) ) {
			$lang = (string) pll_default_language();
			pll_set_post_language( $post_id, $lang );
		}
	}
	$terms = dumitru_updates_terms( true );
	if ( ! $terms ) {
		return false;
	}
	$target = isset( $terms[ $lang ] ) ? $terms[ $lang ] : reset( $terms );

	$uncategorized = array( (int) get_option( 'default_category' ) );
	if ( function_exists( 'pll_get_term_translations' ) ) {
		$uncategorized = array_merge( $uncategorized, array_map( 'intval', array_values( pll_get_term_translations( $uncategorized[0] ) ) ) );
	}
	$keep   = array_diff( array_map( 'intval', wp_get_post_categories( $post_id ) ), $uncategorized );
	$keep[] = $target;
	wp_set_post_categories( $post_id, array_values( array_unique( $keep ) ) );
	update_post_meta( $post_id, DUMITRU_UPDATES_FILED, 1 );
	return true;
}
