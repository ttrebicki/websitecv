import About from '@/components/about/About';
import Contact from '@/components/contact/Contact';
import Experience from '@/components/experience/Experience';
import Footer from '@/components/footer/Footer';
import Hero from '@/components/hero/Hero';
import Nav from '@/components/nav/Nav';
import Practice from '@/components/practice/Practice';
import SkipLink from '@/components/skip-link/SkipLink';
import Toolkit from '@/components/toolkit/Toolkit';
import { WorkSection } from '@/components/work/WorkSection';

const HomePage = () => (
  <>
    <SkipLink />
    <Nav />
    <main id="content" tabIndex={-1}>
      <Hero />
      <WorkSection />
      <Practice />
      <About />
      <Toolkit />
      <Experience />
      <Contact />
    </main>
    <Footer />
  </>
);

export default HomePage;
