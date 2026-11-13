<?php
/**
 * Plugin Name: Rehearsal bootstrap (LOCAL ONLY)
 * Description: Turns a fresh Playground WordPress into the rehearsal copy of
 * the live site on its first two requests (theme and Elementor on, then
 * preview/e2e/rehearsal.php). Used instead of a blueprint, whose runner
 * hangs on Windows. Never install on the live site.
 *
 * @package Dumitru
 */

add_action(
	'wp_loaded',
	function () {
		$stage = get_option( 'rehearsal_stage', '' );
		if ( 'done' === $stage ) {
			return;
		}
		// The first requests can come before Playground has mounted the plugins:
		// a failed activation is simply tried again on the next request.
		if ( '' === $stage || 0 === strpos( $stage, 'error: ' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
			switch_theme( 'dumitru' );
			$result = activate_plugin( 'elementor/elementor.php' );
			update_option( 'rehearsal_stage', is_wp_error( $result ) ? 'error: ' . $result->get_error_message() : 'plugins' );
			return;
		}
		if ( 'plugins' === $stage ) {
			update_option( 'rehearsal_stage', 'seeding' );
			try {
				ob_start();
				require '/preview/e2e/rehearsal.php';
				$out = ob_get_clean();
				update_option( 'rehearsal_stage', 'done' );
				file_put_contents( '/rehearsal/bootstrap.txt', 'done: ' . $out );
			} catch ( Throwable $e ) {
				update_option( 'rehearsal_stage', 'error' );
				file_put_contents( '/rehearsal/bootstrap.txt', 'error: ' . $e->getMessage() . ' ' . $e->getFile() . ':' . $e->getLine() );
			}
		}
	}
);
