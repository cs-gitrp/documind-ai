import { Page, PageTitle } from './page'
import { Spy } from './spy'

export interface Clause {
  id: string
  title: string
  body: React.ReactNode
}

/** Something to be read: a title, the short of it, and clauses with an index beside them. */
export function Plain({ title, updated, short, clauses }: { title: string; updated: string; short: string[]; clauses: Clause[] }) {
  return (
    <Page>
      <PageTitle title={title}>Last changed {updated}.</PageTitle>
      <div className="mt-[clamp(2.5rem,6vh,4.5rem)] grid items-start gap-x-[clamp(2.5rem,6vw,6rem)] gap-y-12 lg:grid-cols-[13rem_minmax(0,44rem)]">
        <div className="hidden lg:sticky lg:top-10 lg:block">
          <Spy items={[['short', 'The short of it'], ...clauses.map((c) => [c.id, c.title] as const)]} vertical />
        </div>
        <div>
          <section id="short" className="sheet scroll-mt-10 rounded-[6px] px-7 py-8 shadow-float sm:px-10 sm:py-10">
            <h2 className="font-display text-[1.6rem]">The short of it</h2>
            <ul className="mt-5 space-y-3.5">
              {short.map((s) => (
                <li key={s} className="flex gap-3.5 text-[16px] leading-relaxed">
                  <span className="mt-[0.72em] h-px w-4 shrink-0 bg-brand" aria-hidden="true" />
                  {s}
                </li>
              ))}
            </ul>
          </section>
          {clauses.map((c) => (
            <section key={c.id} id={c.id} className="plain scroll-mt-10 border-t border-border pt-9 mt-11 first-of-type:border-t-0">
              <h2 className="font-display text-[1.55rem]">{c.title}</h2>
              <div className="mt-4 space-y-4 text-[16px] leading-relaxed text-muted-foreground [&_a]:text-foreground [&_a]:underline [&_a]:decoration-border [&_a]:underline-offset-4 hover:[&_a]:decoration-brand [&_b]:font-medium [&_b]:text-foreground [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">{c.body}</div>
            </section>
          ))}
        </div>
      </div>
    </Page>
  )
}
