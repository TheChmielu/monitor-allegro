'use client';

import { InfoTooltip } from './Tooltip';

interface AcronymProps {
  short: string;
  full: string;
}

export function Acronym({ short, full }: AcronymProps) {
  return (
    <span className="inline-flex items-center gap-1">
      <abbr title={full} className="no-underline cursor-help">
        {short}
      </abbr>
      <InfoTooltip text={full} />
    </span>
  );
}

// Pre-defined acronyms for consistency
export const ACOS = () => (
  <Acronym
    short="ACOS"
    full="Ad Cost of Sale - koszt reklamy podzielony przez przychód z reklamy (C/R). Im niższy, tym lepiej."
  />
);

export const BE = () => (
  <Acronym
    short="BE"
    full="Break-Even - próg opłacalności. Równy marży przed reklamą. Jeśli ACOS > BE, tracisz pieniądze."
  />
);

export const CR = () => (
  <Acronym
    short="CR"
    full="Conversion Rate - współczynnik konwersji. Ile sprzedaży na 100 kliknięć (U/K × 100). Uwaga: quantity może zawierać sprzedaż organic!"
  />
);
