import type { SiteSchema } from "@/types/site";

/**
 * A complete pink-themed bakery site used as the editor's starting point.
 * Ids are fixed (not nanoid) so the sample is deterministic across reloads and tests.
 */
export const sampleSite: SiteSchema = {
  id: "site_sample01",
  name: "Sugar & Crumb Bakery",
  theme: {
    primary: "#DB2777",
    secondary: "#FBCFE8",
    background: "#FFF7FA",
    text: "#3B0A24",
    font: "poppins",
    radius: "lg",
  },
  sections: [
    {
      id: "sec_nav01",
      type: "navbar",
      style: { align: "left", padding: "sm" },
      props: {
        logoText: "Sugar & Crumb",
        logoSize: "md",
        links: [
          { label: "Menu", href: "#menu" },
          { label: "Reviews", href: "#testimonials" },
          { label: "Contact", href: "#contact" },
        ],
      },
    },
    {
      id: "sec_hero01",
      type: "hero",
      style: { align: "left", padding: "lg" },
      props: {
        heading: "Baked fresh every morning, with love",
        subheading:
          "Small-batch cakes, flaky croissants and custom celebration bakes, made in Lahore since 2014.",
        buttonText: "Order a cake",
        imageUrl: "https://picsum.photos/id/999/900/700",
        headingSize: "xl",
      },
    },
    {
      id: "sec_menu01",
      type: "menu",
      style: { align: "center", padding: "lg" },
      props: {
        title: "Today's menu",
        items: [
          { name: "Strawberry Cream Cake", description: "Vanilla sponge, fresh strawberries, whipped cream.", price: "Rs 2,400" },
          { name: "Butter Croissant", description: "72-hour laminated dough, French butter.", price: "Rs 350" },
          { name: "Red Velvet Cupcake", description: "Cream-cheese frosting, cocoa crumb.", price: "Rs 280" },
          { name: "Chocolate Fudge Brownie", description: "Dark chocolate, sea-salt flakes.", price: "Rs 320" },
          { name: "Pistachio Rose Tart", description: "Rose custard, crushed pistachio, petals.", price: "Rs 650" },
          { name: "Cinnamon Roll", description: "Brown-sugar swirl, vanilla glaze.", price: "Rs 400" },
        ],
      },
    },
    {
      id: "sec_testi01",
      type: "testimonials",
      style: { align: "center", padding: "lg", background: "#FCE7F3" },
      props: {
        title: "Loved by our neighbours",
        items: [
          { quote: "The best strawberry cake in town. My daughter asks for it every birthday.", author: "Ayesha K." },
          { quote: "Croissants as good as Paris. I stop here every morning before work.", author: "Bilal R." },
          { quote: "They made our wedding cake and it was perfect, and on time.", author: "Sana & Omar" },
        ],
      },
    },
    {
      id: "sec_contact01",
      type: "contact",
      style: { align: "left", padding: "lg" },
      props: {
        title: "Visit or order",
        email: "hello@sugarandcrumb.pk",
        phone: "+92 300 1234567",
        address: "12 MM Alam Road, Gulberg III, Lahore",
        showForm: true,
      },
    },
    {
      id: "sec_footer01",
      type: "footer",
      style: { align: "center", padding: "md" },
      props: {
        text: "© 2026 Sugar & Crumb Bakery. Baked with love in Lahore.",
        links: [
          { label: "Instagram", href: "#" },
          { label: "Facebook", href: "#" },
        ],
      },
    },
  ],
};
