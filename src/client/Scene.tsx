import { artUrl } from './art'

/** Foto latar: Jaka di petak d5, dirender dari model 3D yang sama dengan bidak permainan. */
export const Scene = () => (
  <picture className="scene">
    <source media="(max-width: 819px)" srcSet={artUrl('hero-mobile')} />
    <img src={artUrl('hero')} alt="" draggable={false} />
  </picture>
)
