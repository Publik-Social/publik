/**
 * Where to register a business, for writers who don't have one yet: Mollie
 * only takes registered businesses in the EEA, Switzerland and the UK.
 * Official pages only. The EU keeps its own list by country.
 */
const EU = "https://europa.eu/youreurope/business/start-grow/start-ups/index_en.htm";
const eu = (name: string) => ({ name, site: "Your Europe", url: EU });

export const REGISTER: { name: string; site: string; url: string }[] = [
  ...["Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czechia", "Denmark", "Estonia", "Finland", "France", "Germany", "Greece", "Hungary", "Ireland", "Italy", "Latvia", "Lithuania", "Luxembourg", "Malta", "Netherlands", "Poland", "Portugal", "Romania", "Slovakia", "Slovenia", "Spain"].map(eu),
  { name: "Iceland", site: "Ísland.is", url: "https://island.is/en/self-employed" },
  { name: "Liechtenstein", site: "the national administration", url: "https://llv.li/en/individuals/job-and-workplace/commercial-register/entries/sole-proprietorship" },
  { name: "Norway", site: "Altinn", url: "https://info.altinn.no/en/start-and-run-business/planning-starting/registration-of-the-enterprise/starting-and-registering-a-sole-proprietorship/" },
  { name: "Sweden", site: "Skatteverket", url: "https://www.skatteverket.se/foretag/drivaforetag/startaochregistrera/fordigsomvillstartaforetag.4.6e8a1495181dad540842251.html" },
  { name: "Switzerland", site: "the Swiss SME portal", url: "https://www.kmu.admin.ch/en/checklist-starting-a-sole-proprietorship" },
  { name: "United Kingdom", site: "GOV.UK", url: "https://www.gov.uk/become-sole-trader" },
].sort((a, b) => a.name.localeCompare(b.name));
