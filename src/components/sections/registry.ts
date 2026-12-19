import PageHero from './PageHero.astro'
import FeaturedWork from './FeaturedWork.astro'
import Domains from './Domains.astro'
import FocusAreas from './FocusAreas.astro'
import Journey from './Journey.astro'
import JourneyPath from './JourneyPath.astro'
import PublicationsList from './PublicationsList.astro'
import WritingList from './WritingList.astro'
import EducationShowcase from './EducationShowcase.astro'
import RichText from './RichText.astro'
import PullQuote from './PullQuote.astro'
import MediaSplit from './MediaSplit.astro'
import CtaBand from './CtaBand.astro'
import ContactLinks from './ContactLinks.astro'

/** Section type -> component. `page_meta` is head metadata, not a section. */
export const sectionRegistry = {
  page_hero: PageHero,
  featured_work: FeaturedWork,
  domains: Domains,
  focus_areas: FocusAreas,
  journey: Journey,
  journey_path: JourneyPath,
  publications_list: PublicationsList,
  writing_list: WritingList,
  education_showcase: EducationShowcase,
  rich_text: RichText,
  pull_quote: PullQuote,
  media_split: MediaSplit,
  cta_band: CtaBand,
  contact_links: ContactLinks,
} as const
