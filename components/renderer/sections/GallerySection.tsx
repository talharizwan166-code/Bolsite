import type { PropsOf, SectionStyle } from "@/types/site";
import { cn } from "@/lib/utils";
import { Container, SectionTitle, SiteImage } from "../primitives";
import { Typed } from "../Typed";

export function GallerySection({ props, style }: { props: PropsOf<"gallery">; style: SectionStyle }) {
  return (
    <Container>
      <SectionTitle align={style.align}>
        <Typed text={props.title} field="title" />
      </SectionTitle>
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-3 @3xl:gap-4">
        {props.images.map((img, i) => (
          <figure
            key={i}
            className={cn("group overflow-hidden", i % 5 === 0 ? "row-span-2 aspect-[3/4.2]" : "aspect-square")}
            style={{ borderRadius: "var(--site-radius-card)" }}
          >
            <SiteImage src={img.url} alt={img.alt} className="transition-transform duration-500 group-hover:scale-105" />
          </figure>
        ))}
      </div>
    </Container>
  );
}
