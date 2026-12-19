import '@/components/home/home.css'
import { Atlas } from '@/components/home/atlas'
import { Connect } from '@/components/home/connect'
import { Desk } from '@/components/home/desk'
import { Hero } from '@/components/home/hero'
import { ManualLink } from '@/components/home/manual-link'
import { Proof } from '@/components/home/proof'
import { Story } from '@/components/home/story/story'

/** Home: the front door, then the tour, then everything the app does, where it reaches, how well, how it works inside, and your own desk. */
export default function HomePage() {
  return (
    <div className="home">
      <Hero />
      <Story />
      <Atlas />
      <Connect />
      <Proof />
      <ManualLink />
      <Desk />
    </div>
  )
}
