import Image from 'next/image';
import styled from 'styled-components';

/** 390px uses the min; 1440px uses the max. Values in between track the viewport. */
const fluid = (at390: number, at1440: number) => {
  const low = Math.min(at390, at1440);
  const high = Math.max(at390, at1440);
  return `clamp(${low}px, calc(${at390}px + ${at1440 - at390} * ((100vw - 390px) / 1050)), ${high}px)`;
};

const TWO_COL = '@media (min-width: 900px)';

export const Article = styled.article`
  background: var(--card);
  border-radius: ${fluid(10, 12)};
  display: grid;
  gap: ${fluid(16, 20)};
  margin-bottom: ${fluid(44, 64)};
  padding: ${fluid(20, 40)};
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

export const Note = styled.p`
  color: var(--ink);
  font-family: var(--font-body);
  font-size: ${fluid(16, 18)};
  line-height: ${fluid(23.2, 27)};
  margin: 0;
  max-width: 46rem;
`;

export const Clients = styled.div`
  display: grid;
  gap: ${fluid(28, 40)};

  ${TWO_COL} {
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.8fr);
    align-items: start;
  }
`;

export const Client = styled.div`
  display: grid;
  gap: ${fluid(12, 16)};
  min-width: 0;
`;

export const Shots = styled.div`
  display: grid;
  gap: ${fluid(12, 16)};

  ${TWO_COL} {
    grid-template-columns: minmax(0, 1.5fr) minmax(8rem, 0.55fr);
    align-items: start;
  }
`;

export const Shot = styled(Image)`
  background: var(--paper);
  border-radius: ${fluid(8, 10)};
  height: auto;
  width: 100%;
`;

export const ClientTitle = styled.h4`
  font-family: var(--font-display);
  font-size: ${fluid(23, 28)};
  font-weight: 500;
  line-height: 1.2;
  margin: 0;
`;

export const Body = styled.p`
  color: var(--ink);
  font-family: var(--font-body);
  font-size: ${fluid(15, 17)};
  line-height: ${fluid(22, 25)};
  margin: 0;
`;

export const ProjectLink = styled.a`
  color: var(--ink);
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
