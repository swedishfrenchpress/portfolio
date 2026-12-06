import { PictureHover } from "@/components/picture-hover";

type Entry = {
  title: string;
  href: string;
  meta: string;
  /** Shown beside the cursor while the title is hovered. */
  picture?: string;
};

export function EntryList({ entries }: { entries: readonly Entry[] }) {
  return (
    <PictureHover as="ul" className="space-y-5">
      {entries.map((item) => (
        <li key={item.title}>
          <a
            href={item.href}
            data-picture={item.picture}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium"
          >
            {item.title}
          </a>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {item.meta}
          </p>
        </li>
      ))}
    </PictureHover>
  );
}
