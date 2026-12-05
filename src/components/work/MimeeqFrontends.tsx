import { site } from '@/content/site';
import {
  Article,
  Aside,
  AsideLine,
  Body,
  Client,
  Clients,
  ClientTitle,
  DesktopValue,
  Details,
  Eyebrow,
  Fact,
  FactLabel,
  Facts,
  Header,
  Heading,
  Kicker,
  MobileValue,
  ProjectLink,
  Rule,
  Shot,
  Title,
  TitleBlock,
} from './MimeeqFrontends.styles';

const frontends = site.work.mimeeq.frontends;
const SHOT_SIZES = '(min-width: 900px) 40vw, 90vw';
const SHOT_QUALITY = 100;
const EXTERNAL_REL = 'noreferrer';

const cases = [
  { id: 'koala', client: frontends.koala, idle: true, later: false },
  { id: 'schenker', client: frontends.schenker, idle: false, later: true },
] as const;

export const MimeeqFrontends = () => (
  <Article>
    <Header>
      <Heading>
        <Kicker>{frontends.kicker}</Kicker>
        <Title>{frontends.title}</Title>
      </Heading>
      <Aside>
        {frontends.aside.desktop.map((line) => (
          <AsideLine key={line}>{line}</AsideLine>
        ))}
      </Aside>
    </Header>
    <Clients>
      {cases.map(({ id, client, idle, later }) => (
        <Client key={id} $later={later}>
          <Shot
            $idle={idle}
            alt={client.image.alt}
            height={client.image.height}
            quality={SHOT_QUALITY}
            sizes={SHOT_SIZES}
            src={client.image.src}
            width={client.image.width}
          />
          <Details>
            <TitleBlock>
              <Eyebrow>{client.eyebrow}</Eyebrow>
              <ClientTitle>{client.title}</ClientTitle>
            </TitleBlock>
            <Body>{client.body}</Body>
            <Facts>
              <Fact>
                <FactLabel>DELIVERY</FactLabel>
                <DesktopValue>{client.delivery.desktop}</DesktopValue>
                <MobileValue>{client.delivery.mobile}</MobileValue>
              </Fact>
              <Fact>
                <FactLabel>TECHNOLOGY</FactLabel>
                <DesktopValue>{client.technology.desktop}</DesktopValue>
                <MobileValue>{client.technology.mobile}</MobileValue>
              </Fact>
            </Facts>
            <Rule />
            <ProjectLink href={client.link.href} rel={EXTERNAL_REL} target="_blank">
              {client.link.label}
            </ProjectLink>
          </Details>
        </Client>
      ))}
    </Clients>
  </Article>
);
