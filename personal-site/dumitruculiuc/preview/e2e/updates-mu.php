<?php
/**
 * Plugin Name: Updates check (LOCAL ONLY)
 * Description: Polylang on, then /?dumitru_updates_test=<step> runs a step of
 * preview/e2e/updates-check.php (mounted at /preview). Never install on the
 * live site.
 *
 * @package Dumitru
 */

$dumitru_updates_step = isset( $_GET['dumitru_updates_test'] ) ? sanitize_key( wp_unslash( $_GET['dumitru_updates_test'] ) ) : '';

// With no language yet, Polylang starts only on its admin screens: start it as there to add them.
if ( 'setup' === $dumitru_updates_step ) {
	add_filter( 'pll_model', function () { return 'PLL_Admin_Model'; } );
	add_filter( 'pll_context', function () { return 'PLL_Admin'; } );
}

add_action(
	'wp_loaded',
	function () use ( $dumitru_updates_step ) {
		// Not while WordPress itself is being installed.
		if ( 'local' !== wp_get_environment_type() || wp_installing() || ! is_blog_installed() || '' === $dumitru_updates_step ) {
			return;
		}
		if ( ! defined( 'POLYLANG_VERSION' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
			$result = activate_plugin( 'polylang/polylang.php' );
			echo is_wp_error( $result ) ? 'error: ' . esc_html( $result->get_error_message() ) : 'polylang on';
			exit;
		}
		require '/preview/e2e/updates-check.php';
		exit;
	},
	100
);
