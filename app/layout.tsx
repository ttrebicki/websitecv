import type { Metadata } from 'next';
import { IBM_Plex_Mono, Inter, Space_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import { cv, heroLead, images, site, siteTitle, siteUrl } from '@/content/site';
import StyledComponentsRegistry from './registry';
import './globals.css';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-space-grotesk',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '700'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-inter',
  display: 'swap',
});

const htmlClassName = `${spaceGrotesk.variable} ${ibmPlexMono.variable} ${inter.variable}`;

const portraitImage = {
  url: images.portrait.src,
  width: images.portrait.width,
  height: images.portrait.height,
  alt: images.portrait.alt,
};

const personJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: siteTitle,
  url: siteUrl,
  jobTitle: cv.role,
  email: site.contact.email.href.replace('mailto:', ''),
  image: `${siteUrl}${images.portrait.src}`,
  sameAs: [site.contact.github.href, site.contact.linkedin.href],
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Warsaw',
    addressCountry: 'PL',
  },
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteTitle,
    template: `%s · ${siteTitle}`,
  },
  description: heroLead,
  applicationName: siteTitle,
  authors: [{ name: siteTitle, url: siteUrl }],
  creator: siteTitle,
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    url: siteUrl,
    title: siteTitle,
    description: heroLead,
    siteName: siteTitle,
    locale: 'en_US',
    images: [portraitImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: siteTitle,
    description: heroLead,
    images: [images.portrait.src],
  },
};

type RootLayoutProps = {
  children: ReactNode;
};

const RootLayout = ({ children }: RootLayoutProps) => (
  <html lang="en" className={htmlClassName}>
    <body>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />
      <StyledComponentsRegistry>{children}</StyledComponentsRegistry>
    </body>
  </html>
);

export default RootLayout;
