const swatchContact = "https://www.swatchgroup.com/en/contact";
const richemontContact = "https://www.richemont.com/news-media/media-contacts/";
const seikoDirectory = "https://www.seikowatches.com/sg-en/company/global/northamerica-global";

interface Research {
  slug: string;
  contact: string;
  contactUrl: string;
  portal: string;
  access: string;
  termsUrl: string;
  terms: string;
  references: string[];
  request: string;
  email?: string;
}

export const researchDate = "2026-11-27";

export const research: Research[] = [
  {
    slug: "rolex", contact: "Rolex SA general enquiries, ask to route to Newsroom", email: "enquiries@rolex.com",
    contactUrl: "https://newsroom.rolex.com/cookie-policy", portal: "https://newsroom.rolex.com/watches",
    access: "Public newsroom. Press membership is generally for journalists and media producers, with other access at Rolex’s discretion.",
    termsUrl: "https://newsroom.rolex.com/legal", terms: "Membership use is editorial. Storage outside eligible editorial use needs a written agreement.",
    references: ["116610LN", "116710BLNR"],
    request: "Both discontinued references are featured on our homepage. Could your archive team identify front views of the black Submariner Date and the blue-and-black GMT-Master II on its Oyster bracelet?",
  },
  {
    slug: "omega", contact: "Swatch Group Media / Press form, ask to route to Omega Press",
    contactUrl: swatchContact, portal: "https://press.omegawatches.com/",
    access: "The press site has registration for exclusive services.",
    termsUrl: "https://press.omegawatches.com/term-of-use/", terms: "The press terms restrict database republication and changes without authorization.",
    references: ["311.30.42.30.01.005"],
    request: "Could you supply the archived Hesalite Moonwatch pictured on its steel bracelet and identify an official file number? It is one of our featured references.",
  },
  {
    slug: "seiko", contact: "Seiko Watch of America, ask to route to communications", email: "custserv@seikousa.com",
    contactUrl: seikoDirectory, portal: "https://www.seikowatches.com/us-en/news",
    access: "Public news releases. A separate downloadable library with independent catalog access is unconfirmed.",
    termsUrl: "https://www.seikowatches.com/us-en/content-requirement", terms: "Secondary use and alterations need authorization.",
    references: ["SPB143J1", "SBDC101", "SRP777"],
    request: "Could you confirm if SPB143J1 and SBDC101 can use the same product image, and supply an archive image of the black SRP777 Turtle?",
  },
  {
    slug: "grand-seiko", contact: "Grand Seiko Corporation of America, ask to route to communications", email: "custserv@grand-seiko.us.com",
    contactUrl: seikoDirectory, portal: "https://www.grand-seiko.com/us-en/news",
    access: "Public releases. Separate program access is unconfirmed.",
    termsUrl: "https://www.grand-seiko.com/us-en/terms-of-use", terms: "Site terms restrict copying, secondary use and alterations.",
    references: ["SBGA211", "SLGH005"],
    request: "Could you identify front views that show the distinct Snowflake and White Birch dial textures? Both references are featured on Watch Hub.",
  },
  {
    slug: "tudor", contact: "Montres Tudor SA, Rue François-Dussaud 3–5–7, 1211 Geneva 26, Switzerland, attention Press Room",
    contactUrl: "https://www.tudorwatch.com/en/data-protection", portal: "https://www.tudorwatch.com/en/pressroom",
    access: "Public model visuals and press kits. Direct media inbox and other download conditions remain unconfirmed.",
    termsUrl: "https://www.tudorwatch.com/en/terms-of-use", terms: "Site content is protected. Permanent catalog and rendition rights are unconfirmed.",
    references: ["79030N"],
    request: "We feature the original black Black Bay Fifty-Eight. Could you provide the launch-era image on its rivet-style bracelet and any asset credit?",
  },
  {
    slug: "casio", contact: "Casio Europe watch division press contact, Philipp Urschel, BOLD", email: "philipp.urschel@boldberlin.com",
    contactUrl: "https://www.casio.com/europe/corporate/press-contacts/", portal: "https://www.casio.com/us/news/",
    access: "Public Casio releases, with supporting assets varying by region.",
    termsUrl: "https://world.casio.com/terms/", terms: "Casio reserves site rights. Request the grant from the regional team responsible for each file.",
    references: ["GA-2100-1A1", "DW-5600E-1V", "GW-M5610U-1"],
    request: "Could you identify the regional rights holder for the all-black GA-2100, the DW-5600E and the solar GW-M5610U, and route us to the U.S. team if needed?",
  },
  {
    slug: "citizen", contact: "Citizen Watch US request form, ask to route to communications",
    contactUrl: "https://www.citizenwatch.com/us/en/contact-us.html", portal: "https://www.citizenwatch-global.com/news/index.html",
    access: "Public releases. Independent press-library access is unconfirmed.",
    termsUrl: "https://www.citizenwatch.com/us/en/legal/terms", terms: "The site reserves content rights. Confirm whether Citizen or a supplier owns the requested image.",
    references: ["NJ0150-56L", "BN0151-09L", "BM8180-03E"],
    request: "Could you identify approved images for the blue Tsuyosa, blue Promaster Diver and Eco-Drive Chandler, and confirm the pictured dial and strap variants?",
  },
  {
    slug: "tissot", contact: "Tissot Press Room", email: "Press@tissot.ch",
    contactUrl: "https://pressroom.tissotwatches.com/press-contacts/?lang=en", portal: "https://pressroom.tissotwatches.com/en/?lang=en",
    access: "Public releases. High-resolution availability may vary by release.",
    termsUrl: "https://www.tissotwatches.com/en-hk/terms-of-use.html", terms: "Public site terms allow limited personal use. Request written press-asset catalog rights.",
    references: ["T137.407.11.041.00", "T137.410.11.041.00", "T120.407.11.041.03"],
    request: "Could you identify separate photos for the blue PRX Powermatic 80 and PRX Quartz, plus the listed Seastar, so readers can see the dial configurations?",
  },
  {
    slug: "hamilton", contact: "Swatch Group Media / Press form, ask to route to Hamilton Press Lounge",
    contactUrl: swatchContact, portal: "https://press.hamiltonwatch.com/",
    access: "The Press Lounge lists releases and offers account registration. Ask about asset-download eligibility.",
    termsUrl: "https://www.hamiltonwatch.com/en-gb/terms-of-use.html", terms: "Public site terms restrict reuse. Press Lounge access and catalog permission require separate confirmation.",
    references: ["H69439931", "H70455533", "H70605731"],
    request: "Could you provide front views of the Khaki Field Mechanical, Khaki Field Auto and 42 mm Murph, including the original strap in each photograph?",
  },
  {
    slug: "longines", contact: "Swatch Group Media / Press form, ask to route to Longines Media Center",
    contactUrl: swatchContact, portal: "https://mediacenter.longines.com/",
    access: "Public collection previews. The Media Center offers accounts for exclusive materials.",
    termsUrl: "https://mediacenter.longines.com/legal/", terms: "The portal states CC BY-NC-ND 3.0. Scope depends on the asset. Request a direct grant for the catalog and responsive renditions.",
    references: ["L3.810.4.53.6", "L3.802.4.63.6", "L3.781.4.56.6"],
    request: "Could you grant catalog and rendition rights for the listed Spirit, Spirit Zulu Time and HydroConquest, and let us know which credits apply to each file?",
  },
  {
    slug: "cartier", contact: "Cartier International Press, listed by Richemont", email: "CartierInternationalPress@cartier.com",
    contactUrl: richemontContact, portal: "https://www.richemont.com/news-media/press-releases-news/cartier-news",
    access: "Public Richemont Cartier releases. Ask about Maison product imagery and archive access.",
    termsUrl: "https://www.richemont.com/news-media/media-library/", terms: "The group library lists media terms. Confirm asset-level Maison rights for permanent catalog use.",
    references: ["WSSA0018", "WSTA0041", "Galbée 2319"],
    request: "Could you identify product photography for the Santos and Tank Must, and let us know whether historical Santos Galbée 2319 files are available?",
  },
  {
    slug: "tag-heuer", contact: "TAG Heuer official inquiry form, ask to route to press",
    contactUrl: "https://www.tagheuer.com/int/en/contact/", portal: "https://www.lvmh.com/en/our-maisons/watches-jewelry/tag-heuer",
    access: "Public LVMH Maison news. Direct independent download access is unconfirmed.",
    termsUrl: "https://www.tagheuer.com/int/en/legal/terms-of-use.html", terms: "Public site terms reserve intellectual property. Request a separate file-specific grant.",
    references: ["WBN2110.BA0639", "CBS2210.FC6534", "CAW211P.FC6356"],
    request: "Could you identify exact-reference photographs for the Carrera Date, Carrera Glassbox and Monaco, including the dial and bracelet or strap shown?",
  },
  {
    slug: "breitling", contact: "Breitling U.S. contact form, ask to route to media relations",
    contactUrl: "https://www.breitling.com/us-en/contact/", portal: "https://www.breitling.cn/press-lounge",
    access: "Official regional Press Lounge and release-specific links. Global catalog download eligibility is unconfirmed.",
    termsUrl: "https://www.breitling.com/am-en/imprint/", terms: "Breitling identifies its site rights. Press-file rights and database use need confirmation.",
    references: ["AB0138211B1P1", "AB0134101C1A1", "AB2010161C1A1"],
    request: "Could you point us to front views of the Navitimer, Chronomat and Superocean Heritage in these precise configurations, including distinct bracelet and strap combinations?",
  },
  {
    slug: "patek-philippe", contact: "Patek Philippe Public Relations, general office +41 22 884 20 20",
    contactUrl: "https://www.patek.com/en/service/frequently-asked-questions/marketing-and-communication",
    portal: "https://static.patek.com/pdf/pressreleases/en/2025_PatekPhilippe_Watches_and_Wonders.pdf",
    access: "The official FAQ invites the press to download releases and directs special requests to public relations. Bulk product-photo access is unconfirmed.",
    termsUrl: "https://static.patek.com/pdf/pressreleases/chs/2016_PatekPhilippe_The_Authorized_Biography.pdf",
    terms: "The official release lists public-relations routing and the general office telephone. Individual catalog-image permissions remain unconfirmed.",
    references: ["5711/1A-010", "3800/1A", "5167A-001"],
    request: "Could you advise whether the Nautilus 5711 and 3800 archives and the Aquanaut 5167 file can supply exact dial and bracelet images under a limited catalog grant?",
  },
  {
    slug: "audemars-piguet", contact: "Audemars Piguet official contact form, choose Press",
    contactUrl: "https://www.audemarspiguet.com/com/en/form/contact-us.html", portal: "https://www.audemarspiguet.com/us/en/news",
    access: "Public stories. A separately licensed downloadable library was unconfirmed.",
    termsUrl: "https://www.audemarspiguet.com/us/en/legal/terms-of-use", terms: "Site content is subject to Audemars Piguet terms. Obtain written asset-level permission.",
    references: ["15510ST.OO.1320ST.06", "15202ST.OO.1240ST.01", "16202ST.OO.1240ST.01"],
    request: "Could you help us distinguish the exact dials of the Royal Oak 15510ST and the outgoing 15202ST and current 16202ST Jumbo models with labeled asset files?",
  },
  {
    slug: "iwc", contact: "IWC Press, listed by Richemont", email: "press-iwc@iwc.com",
    contactUrl: richemontContact, portal: "https://press.iwc.com/",
    access: "Public press material. Check individual asset download terms.",
    termsUrl: "https://www.iwc.com/ww-en/terms-and-legal/terms-of-use", terms: "Public site terms reserve content rights. Permanent use and adaptations require confirmation.",
    references: ["IW328201", "IW371617", "IW377710"],
    request: "Could you provide the black Mark XX, blue-accented Portugieser and, if available, a historical file for the listed Pilot’s Watch Chronograph?",
  },
  {
    slug: "orient", contact: "Epson Newsroom, official press-release contacts route, request Orient routing",
    contactUrl: "https://news.epson.com/news/los-alamitos-hq-ribbon-cutting-ceremony", portal: "https://orient-watch.com/en/news/",
    access: "Public illustrated Orient releases. Independent media-library access is unconfirmed.",
    termsUrl: "https://orient-watch.com/en/terms-of-use/", terms: "Epson requires prior written approval from Epson or the actual rights holder for distribution and modification.",
    references: ["RA-AA0001B19A", "FAC00009N0", "RE-AU0004B00B"],
    request: "Could Epson route us to Orient and Orient Star communications for the listed Kamasu, Bambino and Orient Star, and identify any regional reference equivalents?",
  },
  {
    slug: "jaeger-lecoultre", contact: "Jaeger-LeCoultre press contact, listed by Richemont", email: "jennifer.candalh@jaeger-lecoultre.com",
    contactUrl: richemontContact, portal: "https://press.jaeger-lecoultre.com/media-library/",
    access: "Press access serves journalists and specialist websites.",
    termsUrl: "https://press.jaeger-lecoultre.com/legal-information/", terms: "Terms cover newsworthy editorial use and limited technical changes. Third-party credits can apply.",
    references: ["Q3858520", "Q397848J", "Q4018420"],
    request: "Could you identify front and reverse views for the two Reverso references, and a front view for the Master Control Date?",
  },
  {
    slug: "vacheron-constantin", contact: "Vacheron Constantin press contact, listed by Richemont", email: "anne-marie.belcari@vacheron-constantin.com",
    contactUrl: richemontContact, portal: "https://www.richemont.com/news-media/media-library/",
    access: "Public group library. Maison asset and archives access require confirmation.",
    termsUrl: "https://www.richemont.com/news-media/media-library/", terms: "The group publishes media conditions. Ask the Maison to specify which apply to the individual files and intended use.",
    references: ["4500V/110A-B128", "4520V/210A-B128", "4600E/000A-B442"],
    request: "Could you provide separate photographs of the two generations of the blue Overseas and the listed Fiftysix for exact visual comparison?",
  },
  {
    slug: "bulova", contact: "Bulova request form, ask to route to communications",
    contactUrl: "https://support.bulova.com/hc/en-us/requests/new", portal: "https://www.bulova.com/us/en/",
    access: "Public product pages. A standalone press library for independent sites was unconfirmed.",
    termsUrl: "https://www.bulova.com/us/en/terms", terms: "Personal use only under general site terms. Distribution or modification requires written consent.",
    references: ["96B251", "96K111", "98B320"],
    request: "Could you provide separate images of the two Lunar Pilot references and the Oceanographer so the case sizes and bezel configurations are clear?",
  },
  {
    slug: "timex", contact: "Timex US contact form, ask to route to the press team",
    contactUrl: "https://timex.com/pages/contact", portal: "https://press.timex.com/",
    access: "Public press collections, with availability varying by file.",
    termsUrl: "https://timex.com/pages/terms-conditions", terms: "Consumer terms limit use to personal, noncommercial access. Seek a catalog grant specific to each file.",
    references: ["TW2T22700", "TW2U60900", "TW2V03900"],
    request: "Could you identify official front views for the Marlin, Q Timex and Expedition North, including any archive file for a previous dial or bracelet?",
  },
];
