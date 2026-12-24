import { artUrl } from './art'
import { Jaka } from './Jaka'

/** Latar beranda: Jaka duduk di belakang papan. Meja dan bidak adalah hasil render; Jaka digambar langsung di antaranya. */
export const Scene = () => (
  <div className="scene">
    <div className="set">
      <Photo name="hero-meja" />
      <Jaka frame="meja" mood="halo" follow />
      <Photo name="hero-bidak" />
    </div>
  </div>
)
const Photo = ({ name }: { name: string }) => (
  <picture>
    <source media="(max-width: 819px)" srcSet={artUrl(`${name}-kecil`)} />
    <img src={artUrl(name)} alt="" draggable={false} />
  </picture>
)
