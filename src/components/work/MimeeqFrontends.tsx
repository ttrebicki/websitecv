import { images, site } from '@/content/site';
import {
  Article,
  Body,
  Client,
  Clients,
  ClientTitle,
  Kicker,
  ProjectLink,
  Shot,
  Title,
} from './MimeeqFrontends.styles';

const frontends = site.work.mimeeq.frontends;
const desktopShot = images.koalaDesktop;
const EXTERNAL_REL = 'noreferrer';

export const MimeeqFrontends = () => (
  <Article>
    <Kicker>{frontends.kicker}</Kicker>
    <Title>{frontends.title}</Title>
    <Clients>
      <Client>
        <Shot
          alt={desktopShot.alt}
          height={desktopShot.height}
          sizes="(min-width: 900px) 70vw, 90vw"
          src={desktopShot.src}
          width={desktopShot.width}
        />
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
