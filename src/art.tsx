/*
 * Hand-drawn illustrations.
 * People: Open Peeps by Pablo Stanley (CC0), recoloured to ink, marigold and a range of skin tones.
 * Gift: drawn with Rough.js (MIT). See CREDITS.md.
 */
import friends from './assets/illustrations/friends.svg';
import gift from './assets/illustrations/gift.svg';
import personCoffee from './assets/illustrations/person-coffee.svg';
import personList from './assets/illustrations/person-list.svg';
import personPointing from './assets/illustrations/person-pointing.svg';

const sources = {
  friends,
  gift,
  personCoffee,
  personList,
  personPointing,
};

export type ArtName = keyof typeof sources;

/** Decorative only: the text next to it always carries the meaning. */
export function Art({ name, className = 'art art-md' }: { name: ArtName; className?: string }) {
  return <img src={sources[name]} alt="" className={className} draggable={false} />;
}
