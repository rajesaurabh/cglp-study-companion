import { createFileRoute } from '@tanstack/react-router';
import { Assistant } from '@/components/cglp/assistant';

export const Route = createFileRoute('/')({
  head: () => ({ meta: [
    { title: 'CGLP Assistant — Learn gold loans, gently' },
    { name: 'description', content: 'Your friendly CGLP study companion. Explore gold loans, revise concepts and practise MCQs with a calm chat and voice tutor.' },
    { property: 'og:title', content: 'CGLP Assistant — Learn gold loans, gently' },
    { property: 'og:description', content: 'A quieter study space for Certified Gold Loan Professional students in India, with connected chat and voice tutoring.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:url', content: 'https://cglp-study-companion.lovable.app/' },
    { property: 'og:image', content: 'https://cglp-study-companion.lovable.app/og-image.png' },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: 'CGLP Assistant — Learn gold loans, gently' },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:image', content: 'https://cglp-study-companion.lovable.app/og-image.png' },
  ], links: [
    { rel: 'canonical', href: 'https://cglp-study-companion.lovable.app/' },
  ] }),
  component: Assistant,
});
