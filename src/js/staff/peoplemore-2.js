// ── Account report builder ─────────────────────────────────────────────────
// The Bookings page's builder, pointed at accounts: pick the columns, filter on every field
// an account carries — the tag above all, since "who is in the community" is the question
// staff ask most — and print or export the result. Everything an account can tell us is
// on offer: the profile itself, the tags with their windows, and the riding history
// aggregated from the queue. Choices persist per device, separately from the session
// report's.
const _ACC_COLS=[
  {k:'name',     key:'nameLabel'},
  {k:'email',    key:'repColEmail'},
  {k:'phone',    key:'repColPhone'},
  {k:'rideNews', key:'rideNewsTitle'},
  {k:'tags',     key:'acrColTags'},
  {k:'tagSince', key:'acrColTagSince'},
  {k:'tagUntil', key:'acrColTagUntil'},
  {k:'gender',   key:'genderLabel'},
  {k:'heard',    key:'heardLabel'},
  {k:'age',      key:'acrColAge'},
  {k:'birth',    key:'birthDateLabel'},
  {k:'country',  key:'countryLabel'},
  {k:'nationality',key:'nationalityLabel'},
  {k:'instagram',key:'socInstagram'},
  {k:'igFollowers',key:'igTitle'}, // the count beside the handle (the owner, 2026-10-09)
  {k:'x',        key:'socX'},
  {k:'tiktok',   key:'socTiktok'},
  {k:'linkedin', key:'socLinkedin'},
  {k:'city',     key:'cityLabel'},
  {k:'height',   key:'heightLabel'},
  {k:'type',     key:'repColType'},
  {k:'joined',   key:'acrColJoined'},
  {k:'bookings', key:'acrColBookings'},
  {k:'rides',    key:'acrColRides'},
  {k:'commRides',key:'acrColCommRides'},
  {k:'upcoming', key:'acrColPending'},
  {k:'noshows',  key:'statusNoshow'},
  {k:'cancelled',key:'statusCancelled'},
  {k:'lastRide', key:'acrColLastRide'},
  {k:'lastSeen', key:'amfSeen'},     // last opened the app or the website (the owner, 2026-10-11)
  {k:'lastSignin',key:'amfSignedIn'}, // last signed in
  {k:'lastLogin', key:'acrColLastLogin'}, // the later of the two, the day only (the owner, 2026-10-17)
  {k:'active14', key:'acrColActive14'},
  {k:'active30', key:'acrColActive30'},
  {k:'minutes',  key:'commStatMinutes'},
  {k:'spent',    key:'acrColSpent'},
  {k:'pay',      key:'defaultPayLabel'},
  {k:'hidden',   key:'hiddenTypesLabel'},
  {k:'sneeds',   key:'snLabel'}, // holds the special needs tag (2026-10-23)
  {k:'infl',     key:'infLabel'}, // holds the influencer tag (2026-11-12)
  {k:'fblog',    key:'foodLabel'}, // holds the food blogger tag (2026-11-14)
  {k:'fwork',    key:'fwkLabel'},  // holds the food worker tag (2026-11-15)
  {k:'proLaw',   key:'lawLabel'},  // holds the lawyer tag (2026-11-18)
  {k:'proHrt',   key:'hrtLabel'},  // the HR tag
  {k:'proSnr',   key:'snrLabel'},  // the senior tag
  {k:'proMkt',   key:'mktLabel'},  // the marketing tag
  {k:'proDoc',   key:'docLabel'},  // the medical doctor tag (2026-11-19)
  {k:'proPif',   key:'pifLabel'},  // the PIF & subsidiaries tag: the company, or Yes when none
  {k:'proRcb',   key:'rcbLabel'},  // the raw carbon bike tag (2026-11-25)
  {k:'proCub',   key:'cubLabel'},  // the customized bike tag
  {k:'proBnk',   key:'bnkLabel'},  // the banker tag (2026-11-26): the bank, or Yes when none
  {k:'proFri',   key:'friLabel'},  // the Friday Ride tag (2026-12-06)
  {k:'proT1t',   key:'t1Label'},   // the T100 tag (2026-12-09)
  {k:'proTnt',   key:'tntLabel'},  // the Triathlon KSA Federation National Team tag (2026-12-14)
  {k:'proDip',   key:'dipLabel'},  // the Diplomat tag (2026-12-07)
  {k:'sports',   key:'acrColSports'}, // the sports an account competes in (2026-11-11; read by _acrSpRead)
  {k:'sportN',   key:'acrColSportN'}, // and how many
];
const _ACC_SECTIONS=[
  {k:'summary', key:'repOptSummary'},
  {k:'natCount',key:'acrSectNatCount'},
  {k:'natMissing',key:'acrSectNatMissing'},
  {k:'natFew',  key:'acrSectNatFew'},
  {k:'tags',    key:'acrSectTags'},
  {k:'ig',      key:'igSectTotal'}, // every listed account's followers added up
  {k:'igAvg',   key:'igSectAvg'},   // and their average, beside the community's (2026-10-09)
  {k:'sneeds',  key:'snLabel'},     // how many hold the special needs tag, and their share among customers and the community (2026-10-23)
  {k:'infl',    key:'infLabel'},    // and the same for the influencer tag (2026-11-12)
  {k:'fblog',   key:'foodLabel'},   // and for the food blogger tag (2026-11-14)
  {k:'fwork',   key:'fwkLabel'},    // and for the food worker tag (2026-11-15)
  {k:'proLaw',  key:'lawLabel'},    // and for the four work tags (2026-11-18)
  {k:'proHrt',  key:'hrtLabel'},
  {k:'proSnr',  key:'snrLabel'},
  {k:'proMkt',  key:'mktLabel'},
  {k:'proDoc',  key:'docLabel'},    // and for the medical doctor and PIF tags (2026-11-19)
  {k:'proPif',  key:'pifLabel'},
  {k:'proRcb',  key:'rcbLabel'},    // and for the raw carbon bike and customized bike tags (2026-11-25)
  {k:'proCub',  key:'cubLabel'},
  {k:'proBnk',  key:'bnkLabel'},    // and for the banker tag (2026-11-26)
  {k:'proFri',  key:'friLabel'},    // and for the Friday Ride tag (2026-12-06)
  {k:'proT1t',  key:'t1Label'},     // and for the T100 tag (2026-12-09)
  {k:'proTnt',  key:'tntLabel'},    // and for the National Team tag (2026-12-14)
  {k:'proDip',  key:'dipLabel'},    // and for the Diplomat tag (2026-12-07)
  {k:'sports',  key:'acrSectSports'},   // sports in use, athletes, answered and not (2026-11-11)
  {k:'sportWho',key:'acrSectSportWho'}, // each sport: how many on the list compete in it, and who
  {k:'sportList',key:'acrSectSportList'}, // each sport with its accounts listed under it, the nationalities' way (2026-11-12)
];
// How many nationalities the nationality breakdown names before the rest becomes one
// "Other" slice. 0 is all of them. The other breakdowns keep the house default of seven.
const _ACC_NAT_TOPS=[10,20,50,0];
// Who the two nationality sections count among (natMissingIn, natFewIn): every customer, the
// community's members, or both - each printed apart.
const _ACC_NAT_IN=[['accounts','acrAmongAcc'],['community','acrAmongComm'],['both','acrAmongBoth']];
