// The ONLY video map pages should read. Raw product_videos.json is never edited;
// video_overrides.json hides unfit videos and corrects `official`.
import raw from './product_videos.json';
import overrides from './video_overrides.json';
import { applyVideoOverrides } from '../lib/productVideos.mjs';

export type ProductVideo = { video_id: string; title: string; channel: string; official?: boolean; source?: string };
export const visibleVideos = applyVideoOverrides(raw as Record<string, ProductVideo>, overrides as Record<string, any>) as Record<string, ProductVideo>;
export default visibleVideos;

// Listing cards (/best/, /brands/, /categories/, /posts/, article deal cards, TopDeals) get no video:
// their play badge used to leave the site for Plugin Boutique, and only the home page had the modal.
// Videos now live on the price pages, next to the price and the buy button.
export const cardVideos: Record<string, never> = {};
