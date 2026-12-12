<?php
/**
 * One project card (home page and projects page).
 *
 * @package Dumitru
 *
 * @var array $args { card: see dumitru_projects() and dumitru_elementor_work_args() }
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
$card = $args['card'];
?>
<?php $tag = '' !== $card['url'] ? 'a' : 'div'; ?>
<<?php echo $tag; // phpcs:ignore ?> class="product<?php echo ! empty( $card['fill'] ) && $card['logo'] ? ' product--photo' : ''; ?>"<?php if ( 'a' === $tag ) { echo ' href="' . esc_url( $card['url'] ) . '"' . dumitru_link_attrs( $card['url'] ); } // phpcs:ignore ?>>
	<span class="product__top">
		<span class="silk figures"><?php echo esc_html( $card['code'] ); ?></span>
		<span class="silk figures"><?php echo esc_html( $card['year'] ); ?></span>
	</span>
	<span class="product__mark">
		<?php
		if ( $card['logo'] ) {
			echo wp_get_attachment_image( $card['logo'], ! empty( $card['fill'] ) ? 'medium_large' : 'medium', false, array( 'alt' => '', 'loading' => 'lazy' ) );
		} else {
			echo '<span class="product__initial" aria-hidden="true">' . esc_html( mb_substr( $card['name'], 0, 1 ) ) . '</span>';
		}
		?>
	</span>
	<span class="product__name"><?php echo esc_html( $card['name'] ); ?><?php if ( ! empty( $card['temp'] ) ) : ?> <span class="tag-placeholder"><?php esc_html_e( 'Placeholder', 'dumitru' ); ?></span><?php endif; ?></span>
	<?php if ( '' !== $card['does'] ) : ?>
		<span class="product__does"><?php echo esc_html( $card['does'] ); ?></span>
	<?php endif; ?>
	<?php if ( 'a' === $tag ) : ?>
		<span class="product__go seat" aria-hidden="true"><?php echo dumitru_arrow(); // phpcs:ignore ?></span>
	<?php endif; ?>
</<?php echo $tag; // phpcs:ignore ?>>
