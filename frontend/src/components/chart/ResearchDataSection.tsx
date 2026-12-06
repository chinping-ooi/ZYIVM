import type { ReactNode } from 'react';

export function ResearchDataSection({
  title,
  label = title,
  children,
}: {
  title: string;
  label?: string;
  children: ReactNode;
}) {
  return (
    <section className="research-data-group" aria-label={label}>
      <details open>
        <summary>
          <h3>{title}</h3>
        </summary>
        <div className="research-data-section-body">{children}</div>
      </details>
    </section>
  );
}
