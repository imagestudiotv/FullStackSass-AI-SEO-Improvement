<?php
/**
 * Newsletter band (when set up), contact and social links, copyright.
 * Email and social links come from the home page's Elementor "Contact and
 * social" widget when there is one, else from the Customizer.
 *
 * @package Dumitru
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$dumitru_email  = dumitru_site_value( 'email' );
$dumitru_social = dumitru_social_links();
$dumitru_news   = dumitru_newsletter_settings();
$dumitru_band   = $dumitru_news ? dumitru_render_newsletter( $dumitru_news['shortcode'], 'band' ) : '';
?>

<?php if ( '' !== $dumitru_band && '' !== $dumitru_news['title'] ) : ?>
	<div class="closer">
		<div class="rack">
			<section class="plate plate--contrast plate--screwed band" aria-labelledby="band-title">
				<div class="band__copy">
					<p class="silk band__kicker"><?php echo esc_html( '' !== $dumitru_news['kicker'] ? $dumitru_news['kicker'] : __( 'Newsletter', 'dumitru' ) ); ?></p>
					<h2 id="band-title" class="band__title"><?php echo esc_html( $dumitru_news['title'] ); ?></h2>
					<?php if ( '' !== $dumitru_news['text'] ) : ?>
						<p class="band__text"><?php echo esc_html( $dumitru_news['text'] ); ?></p>
					<?php endif; ?>
				</div>
				<div class="band__form">
					<?php echo $dumitru_band; // phpcs:ignore WordPress.Security.EscapeOutput -- the newsletter plugin's own form. ?>
					<?php if ( '' !== $dumitru_news['note'] ) : ?>
						<p class="band__note"><?php echo esc_html( $dumitru_news['note'] ); ?></p>
					<?php endif; ?>
				</div>
			</section>
		</div>
	</div>
<?php endif; ?>

<footer class="site-footer">
	<div class="rack">
		<div class="footer-panel">
			<?php if ( '' !== $dumitru_email && is_email( $dumitru_email ) ) : ?>
				<a class="footer-email" href="<?php echo esc_url( 'mailto:' . antispambot( $dumitru_email ) ); ?>">
					<span class="silk"><?php esc_html_e( 'Write to me', 'dumitru' ); ?></span>
					<span class="footer-email__address"><?php echo esc_html( antispambot( $dumitru_email ) ); ?></span>
				</a>
			<?php endif; ?>

			<?php if ( $dumitru_social ) : ?>
				<ul class="knobs">
					<?php foreach ( $dumitru_social as $dumitru_link ) : ?>
						<li>
							<span class="silk silk--sm" aria-hidden="true"><?php echo esc_html( $dumitru_link['label'] ); ?></span>
							<a class="knob knob--<?php echo esc_attr( $dumitru_link['finish'] ); ?>" href="<?php echo esc_url( $dumitru_link['url'] ); ?>" target="_blank" rel="me noopener">
								<?php echo dumitru_social_icon( $dumitru_link['key'] ); // phpcs:ignore WordPress.Security.EscapeOutput -- fixed SVG. ?>
								<span class="screen-reader-text"><?php echo esc_html( $dumitru_link['label'] ); ?></span>
							</a>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>

			<p class="footer-copy silk">© <?php echo esc_html( wp_date( 'Y' ) . ' ' . dumitru_name() ); ?><?php if ( function_exists( 'dumitru_ga4_id' ) && '' !== dumitru_ga4_id() ) : ?> · <a href="#" data-dc-consent-open><?php esc_html_e( 'Cookie settings', 'dumitru' ); ?></a><?php endif; ?></p>
		</div>
	</div>
</footer>

<?php wp_footer(); ?>
</body>
</html>
