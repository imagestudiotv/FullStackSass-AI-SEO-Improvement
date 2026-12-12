<?php
/**
 * Template Name: Projects page (all projects)
 * Template Post Type: page
 *
 * Every project from the home page's "Projects" widget (in this page's
 * language): the big ones as cards, all the others in a grid. They are
 * edited in one place, the home page; this page's own text (title, and the
 * editor or Elementor content) is the introduction above them.
 *
 * @package Dumitru
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();

$dumitru_all = dumitru_all_projects();
?>
<main id="main" class="listing projects-page">
	<div class="rack">
		<section class="plate">
			<header class="listing__head">
				<p class="silk"><a class="article__back" href="<?php echo esc_url( function_exists( 'pll_home_url' ) ? pll_home_url() : home_url( '/' ) ); ?>">&larr; <?php esc_html_e( 'Home', 'dumitru' ); ?></a></p>
				<h1 class="display-2"><?php the_title(); ?></h1>
				<?php
				while ( have_posts() ) :
					the_post();
					if ( '' !== trim( get_the_content() ) ) :
						?>
						<div class="listing__lede"><?php the_content(); ?></div>
						<?php
					endif;
				endwhile;
				?>
			</header>

			<?php if ( $dumitru_all['cards'] ) : ?>
				<div class="catalogue catalogue--<?php echo esc_attr( min( 3, count( $dumitru_all['cards'] ) ) ); ?>">
					<?php foreach ( $dumitru_all['cards'] as $dumitru_card ) : ?>
						<?php get_template_part( 'template-parts/project-card', null, array( 'card' => $dumitru_card ) ); ?>
					<?php endforeach; ?>
				</div>
			<?php endif; ?>

			<?php if ( $dumitru_all['shelf'] ) : ?>
				<?php dumitru_strip( '+', __( 'More projects', 'dumitru' ), sprintf( /* translators: %d: number of projects. */ _n( '%d project', '%d projects', count( $dumitru_all['shelf'] ), 'dumitru' ), count( $dumitru_all['shelf'] ) ), 'h2' ); ?>
				<ul class="project-grid">
					<?php foreach ( $dumitru_all['shelf'] as $dumitru_item ) : ?>
						<li>
							<?php $dumitru_tag = '' !== $dumitru_item['url'] ? 'a' : 'div'; ?>
							<<?php echo $dumitru_tag; // phpcs:ignore ?> class="project-tile"<?php if ( 'a' === $dumitru_tag ) { echo ' href="' . esc_url( $dumitru_item['url'] ) . '"' . dumitru_link_attrs( $dumitru_item['url'] ); } // phpcs:ignore ?>>
								<span class="project-tile__mark">
									<?php
									if ( $dumitru_item['logo'] ) {
										echo wp_get_attachment_image( $dumitru_item['logo'], 'medium', false, array( 'alt' => '', 'loading' => 'lazy' ) );
									} else {
										echo '<span class="product__initial" aria-hidden="true">' . esc_html( mb_substr( $dumitru_item['name'], 0, 1 ) ) . '</span>';
									}
									?>
								</span>
								<span class="project-tile__text">
									<span class="project-tile__name"><?php echo esc_html( $dumitru_item['name'] ); ?><?php if ( ! empty( $dumitru_item['temp'] ) ) : ?> <span class="tag-placeholder"><?php esc_html_e( 'Placeholder', 'dumitru' ); ?></span><?php endif; ?></span>
									<?php if ( '' !== $dumitru_item['does'] ) : ?>
										<span class="project-tile__does"><?php echo esc_html( $dumitru_item['does'] ); ?></span>
									<?php endif; ?>
								</span>
								<?php if ( '' !== $dumitru_item['year'] ) : ?>
									<span class="silk figures project-tile__year"><?php echo esc_html( $dumitru_item['year'] ); ?></span>
								<?php endif; ?>
							</<?php echo $dumitru_tag; // phpcs:ignore ?>>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>

			<?php if ( ! $dumitru_all['cards'] && ! $dumitru_all['shelf'] ) : ?>
				<div class="empty"><p><?php esc_html_e( 'No projects yet.', 'dumitru' ); ?></p></div>
			<?php endif; ?>
		</section>
	</div>
</main>
<?php
get_footer();
