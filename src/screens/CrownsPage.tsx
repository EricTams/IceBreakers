import { AvatarImage } from '../shared/AvatarImage'
import { AVATARS } from '../shared/avatars'

/** Every icon wearing the winner's crown, at #/crowns, with its two colours. */
export function CrownsPage() {
  return (
    <div className="screen crowns">
      <h1 className="headline">Crowns</h1>
      <p className="tagline">What each character looks like when they win.</p>
      <div className="crowns__grid">
        {AVATARS.map(({ id, colors }) => (
          <figure key={id} className="crowns__card">
            <AvatarImage avatarId={id} scale={3} crowned />
            <figcaption>{id}</figcaption>
            <div className="crowns__colors">
              {colors.map((color) => (
                <span key={color} style={{ background: color }} title={color} />
              ))}
            </div>
          </figure>
        ))}
      </div>
    </div>
  )
}
