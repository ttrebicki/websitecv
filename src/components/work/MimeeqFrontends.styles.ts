import Image from 'next/image';
import styled, { css, keyframes } from 'styled-components';

/** 390px uses the min; 1440px uses the max. Values in between track the viewport. */
const fluid = (at390: number, at1440: number) => {
  const low = Math.min(at390, at1440);
  const high = Math.max(at390, at1440);
  return `clamp(${low}px, calc(${at390}px + ${at1440 - at390} * ((100vw - 390px) / 1050)), ${high}px)`;
};

const TWO_COL = '@media (min-width: 900px)';

/** Heading fades up once as it enters. Matches the Figma move, without replaying the 4.6s timeline. */
const headingRise = keyframes`
  from {
    opacity: 0.8;
    transform: translateY(12px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

/** Case study rises, overshoots by 2px, then settles. Played once on entry. */
const caseRise = keyframes`
  from {
    opacity: 0.7;
    transform: translateY(24px);
  }

  70% {
    opacity: 1;
    transform: translateY(-2px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

/** Laptop mockup breathes by 1.2% on the same 4.6s loop as the Figma timeline. */
const laptopBreathe = keyframes`
  0%,
  23.91% {
    transform: scale(1);
    animation-timing-function: ease-in-out;
  }

  55.43% {
    transform: scale(1.012);
    animation-timing-function: ease-in-out;
  }

  89.13%,
  100% {
    transform: scale(1);
  }
`;

const restMotion = css`
  @media (prefers-reduced-motion: reduce) {
    animation: none;
    transform: none;
  }
`;

const enterOnce = css`
  animation-duration: 0.7s;
  animation-timing-function: ease-out;
  animation-fill-mode: both;
  animation-timeline: view();
  animation-range: entry 0% entry 35%;
  ${restMotion}
`;

export const Article = styled.article`
  display: grid;
  gap: ${fluid(28, 32)};
  margin-bottom: ${fluid(44, 64)};
`;

export const Header = styled.header`
  display: flex;
  flex-direction: column;
  gap: ${fluid(16, 16)};
  animation-name: ${headingRise};
  ${enterOnce}

  ${TWO_COL} {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
    gap: 48px;
  }
`;

export const Heading = styled.div`
  display: grid;
  gap: 16px;
  min-width: 0;

  ${TWO_COL} {
    width: min(934px, 68%);
  }
`;

export const Kicker = styled.p`
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: ${fluid(10, 12)};
  font-weight: 500;
  line-height: ${fluid(14.5, 17.4)};
  margin: 0;
`;

export const Title = styled.h3`
  font-family: var(--font-display);
  font-size: ${fluid(31, 40)};
  font-weight: 500;
  line-height: ${fluid(34.1, 44)};
  margin: 0;
`;

export const Aside = styled.div`
  display: none;
  color: var(--muted);
  font-family: var(--font-body);
  font-size: 16px;
  font-weight: 400;
  line-height: 24px;

  ${TWO_COL} {
    display: block;
    width: 330px;
    flex: 0 0 330px;
  }
`;

export const AsideLine = styled.p`
  margin: 0;
`;

export const Clients = styled.div`
  display: grid;
  gap: ${fluid(44, 32)};

  ${TWO_COL} {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: start;
  }
`;

export const Client = styled.div<{ $later?: boolean }>`
  display: flex;
  flex-direction: column;
  min-width: 0;
  animation-name: ${caseRise};
  ${enterOnce}
  ${({ $later }) =>
    $later &&
    css`
      animation-range: entry 8% entry 42%;
    `}
`;

export const Details = styled.div`
  display: grid;
  gap: 16px;
  padding-top: ${fluid(20, 24)};
`;

export const TitleBlock = styled.div`
  display: grid;
  gap: 12px;
`;

export const Shot = styled(Image)<{ $idle?: boolean }>`
  border-radius: ${fluid(8, 10)};
  height: auto;
  width: 100%;
  transform-origin: 50% 50%;
  ${({ $idle }) =>
    $idle &&
    css`
      animation: ${laptopBreathe} 4.6s ease-in-out infinite;
    `}
  ${restMotion}
`;

export const Eyebrow = styled.p`
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: ${fluid(10, 11)};
  font-weight: 500;
  line-height: ${fluid(14.5, 15.95)};
  margin: 0;
`;

export const ClientTitle = styled.h4`
  font-family: var(--font-display);
  font-size: ${fluid(31, 36)};
  font-weight: 500;
  line-height: ${fluid(34.72, 40.32)};
  margin: 0;
`;

export const Body = styled.p`
  color: var(--ink);
  font-family: var(--font-body);
  font-size: ${fluid(15, 17)};
  line-height: ${fluid(22, 25.5)};
  margin: 0;
  max-width: 75rem;
`;

export const Facts = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${fluid(18, 32)};
`;

export const Fact = styled.div`
  display: grid;
  gap: 7px;
  min-width: 0;
`;

export const FactLabel = styled.p`
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: ${fluid(9, 10)};
  font-weight: 500;
  line-height: 14.5px;
  margin: 0;
`;

const factValue = css`
  color: var(--ink);
  font-family: var(--font-body);
  font-size: ${fluid(13, 15)};
  font-weight: 500;
  line-height: ${fluid(18.85, 21.75)};
  margin: 0;
`;

export const DesktopValue = styled.p`
  ${factValue}
  display: none;

  ${TWO_COL} {
    display: block;
  }
`;

export const MobileValue = styled.p`
  ${factValue}

  ${TWO_COL} {
    display: none;
  }
`;

export const Rule = styled.hr`
  border: 0;
  height: 1px;
  margin: 0;
  background: var(--line);
  width: 100%;
`;

export const ProjectLink = styled.a`
  align-items: center;
  color: var(--ink);
  display: inline-flex;
  font-family: var(--font-mono);
  font-size: ${fluid(13, 14)};
  font-weight: 500;
  line-height: ${fluid(18.85, 20.3)};
  min-height: 44px;
  text-decoration: none;
  width: fit-content;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 3px;
  }
`;
