// Site-wide config for the NCAA stats subdomain. Same shape as the NBA and
// WNBA sites' config.js so the three stay easy to diff.

export const SITE = {
  name: "NCAA Stats",
  parentName: "Highlight Factory",
  url: "https://ncaa.highlightfactory.app",
  parentUrl: "https://highlightfactory.app",
  nbaUrl: "https://nba.highlightfactory.app",
  wnbaUrl: "https://wnba.highlightfactory.app",
  tagline: "Every Division I team, men's and women's — ratings, four factors, leaders and every player.",
  appStoreUrl: "https://apps.apple.com/app/apple-store/id6822484641",
  appStoreProviderToken: "52135800",
  contactEmail: "hello@highlightfactory.app",
};

export const appStoreLink = (placement) =>
  `${SITE.appStoreUrl}?pt=${SITE.appStoreProviderToken}&ct=ncaa-site-${placement}&mt=8`;

export const NAV_LINKS = [
  { href: SITE.nbaUrl, label: "NBA Stats" },
  { href: SITE.wnbaUrl, label: "WNBA Stats" },
];
