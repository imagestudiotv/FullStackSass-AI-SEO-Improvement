<?php
/**
 * Plugin Name: Rehearsal helpers (LOCAL ONLY)
 * Description: Keeps outgoing mail in /rehearsal/mail/ instead of sending it,
 * and can treat this address as the live one. Never install on the live site.
 *
 * @package Dumitru
 */

// Mail: one JSON file per message, nothing leaves the machine.
add_filter(
	'pre_wp_mail',
	function ( $return, $atts ) {
		wp_mkdir_p( '/rehearsal/mail' );
		file_put_contents( '/rehearsal/mail/' . microtime( true ) . '.json', wp_json_encode( $atts ) );
		return true;
	},
	10,
	2
);

// "Production" switch for the Analytics test: POST /wp-json/rehearsal/v1/production {"on":true}.
add_filter(
	'dumitru_production_host',
	function ( $host ) {
		return get_option( 'rehearsal_production' ) ? wp_parse_url( home_url(), PHP_URL_HOST ) : $host;
	}
);
add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'rehearsal/v1',
			'/production',
			array(
				'methods'             => 'POST',
				'permission_callback' => function () {
					return current_user_can( 'manage_options' );
				},
				'callback'            => function ( $request ) {
					update_option( 'rehearsal_production', (bool) $request->get_param( 'on' ) );
					return array( 'production' => (bool) get_option( 'rehearsal_production' ) );
				},
			)
		);
	}
);

// The {unsubscription_url} the Newsletter plugin puts in every newsletter for a
// subscriber (no newsletter is sent in the rehearsal): GET /wp-json/rehearsal/v1/unsubscribe-url?email=…
add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'rehearsal/v1',
			'/unsubscribe-url',
			array(
				'methods'             => 'GET',
				'permission_callback' => function () {
					return current_user_can( 'manage_options' );
				},
				'callback'            => function ( $request ) {
					$user = Newsletter::instance()->get_user( sanitize_email( (string) $request->get_param( 'email' ) ) );
					return array( 'url' => $user ? NewsletterUnsubscription::instance()->get_unsubscribe_url( $user ) : '' );
				},
			)
		);
	}
);
