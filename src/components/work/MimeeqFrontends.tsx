import { images, site } from '@/content/site';
import {
  Article,
  Body,
  Client,
  Clients,
  ClientTitle,
  Kicker,
  Note,
  ProjectLink,
  Shot,
  Shots,
  Title,
} from './MimeeqFrontends.styles';

const frontends = site.work.mimeeq.frontends;
const desktopShot = images.koalaDesktop;
const mobileShot = images.koalaMobile;
const EXTERNAL_REL = 'noreferrer';

export const MimeeqFrontends = () => (
  <Article>
    <Kicker>{frontends.kicker}</Kicker>
    <Title>{frontends.title}</Title>
    <Note>{frontends.note}</Note>
    <Clients>
      <Client>
        <Shots>
          <Shot
            alt={desktopShot.alt}
            height={desktopShot.height}
            sizes="(min-width: 900px) 36vw, 90vw"
            src={desktopShot.src}
            width={desktopShot.width}
          />
          <Shot
            alt={mobileShot.alt}
            height={mobileShot.height}
            sizes="(min-width: 900px) 14vw, 40vw"
            src={mobileShot.src}
            width={mobileShot.width}
          />
        </Shots>
        <ClientTitle>{frontends.koala.title}</ClientTitle>
        <Body>{frontends.koala.body}</Body>
        <ProjectLink href={frontends.koala.link.href} rel={EXTERNAL_REL} target="_blank">
          {frontends.koala.link.label}
        </ProjectLink>
      </Client>
      <Client>
        <ClientTitle>{frontends.schenker.title}</ClientTitle>
        <Body>{frontends.schenker.body}</Body>
        <ProjectLink href={frontends.schenker.link.href} rel={EXTERNAL_REL} target="_blank">
          {frontends.schenker.link.label}
        </ProjectLink>
      </Client>
    </Clients>
  </Article>
);
