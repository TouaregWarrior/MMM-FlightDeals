# MMM-FlightDeals

A [MagicMirror²](https://magicmirror.builders/) module by TouaregWarrior that discovers affordable flights to destinations you might not have considered. Set your budget, departure airports and preferred dates, then let the mirror find your next adventure.

The inspiration was an annual challenge with workmates: where can we fly for £100 return for a short break?

## Example

![MMM-FlightDeals showing a compact two-line summary in demo mode](MMM-FlightDeals.png)

The module displays example deals within a 180-day rolling search window in demo mode, with QR codes disabled and bundled country flag images. The compact search summary shows airports and flight type on the first line, departure window, stay length and budget on the second; exact date and deadline details appear only when configured. Actual prices are supplied by Google Flights through SerpApi when a key is configured. This PNG is an illustrative layout preview from the demo dataset; not a live MagicMirror screenshot.

## Features

- Flexible budget-led flight discovery across multiple departure airports, without choosing a destination first.
- Return or one-way flights, a rolling departure window or fixed dates, and custom short-break lengths.
- Search a specific date range by departure and return weekdays, or supply an explicit set of outbound/return date pairs.
- Filters for direct flights, maximum flight time, weekend trips, airport codes, regions, countries and destinations.
- Compact rotating table with 16px flight text and tighter rows showing dates, departure airport and quoted fare, with bundled full-colour country flag images and the airline in brackets beside the destination by default, plus optional duration and discount.
- Highlight destinations appearing since the previous search and track price movements for identical itineraries.
- Scan the rotating QR code with your phone to open the matching Google Flights result; no touch screen required. QR codes are generated locally.
- Persistent cache of successful searches, plus a safety limit on request attempts, shared across module instances using the same key.
- Configurable display and no additional npm runtime dependencies.
- Clearly labelled demo mode to try the module before requesting an API key.

## Requirements

- A working MagicMirror² installation.
- Node.js 20 or later (uses built-in fetch).
- Internet access and a [SerpApi account](https://serpapi.com/) with an API key for live searches. Demo mode works without an account.
- A writable module directory for the private local request counter and cache.
- No extra npm packages or system dependencies required. Country flags are bundled PNG images that do not require an emoji font or additional network requests.

## Installation

Choose one installation method, then follow [Configuration](#configuration).

### Using Git

```shell
cd ~/MagicMirror/modules
git clone https://github.com/TouaregWarrior/MMM-FlightDeals.git
```

### Using a ZIP file

Extract the release ZIP into `~/MagicMirror/modules`. The archive already contains the `MMM-FlightDeals` directory. Check that the main JavaScript file is at:

```text
~/MagicMirror/modules/MMM-FlightDeals/MMM-FlightDeals.js
```

There are no runtime npm dependencies; no npm install is needed. Copy the entire module, including the `flags` directory.

## Configuration

### API key

Create a free [SerpApi account](https://serpapi.com/users/sign_up) and copy your API key from the [API key dashboard](https://serpapi.com/manage-api-key). Keep it private; don't include a real key in a GitHub issue, commit or screenshot.

For your first test, use `demoMode: true`. Then replace `YOUR_API_KEY` with your own key and switch demo mode off for live searches. On a server installation you can instead leave `apiKey` empty and set the `SERPAPI_API_KEY` environment variable in the process running MagicMirror (including the PM2 environment if relevant). MagicMirror configuration may be visible to clients on the network; use a trusted/local network.

### Minimal configuration

Open `~/MagicMirror/config/config.js` and add the module object below to your existing `modules` array, keeping your other modules in place.

```js
modules: [
  {
    module: "MMM-FlightDeals",
    position: "top_right",
    config: {
      apiKey: "YOUR_API_KEY",
      departureAirports: ["MAN", "EMA", "LBA"],
      maxPrice: 100,
      tripType: "return",
      minTripDays: 2,
      maxTripDays: 4
    }
  }
]
```

The default is a one-adult, economy, nonstop return search in GBP, with departures over the next 90 days and stays of two to four nights.

### Full configuration example

Replace the example key with your own. To use fixed departure dates, set both `departureDateFrom` and `departureDateTo` (for example `"2027-02-01"` and `"2027-04-30"`), or leave them empty for a rolling search. To restrict the return date, set `returnDateTo`. The examples below explain weekday searches and specific date pairs.

```js
{
  module: "MMM-FlightDeals",
  position: "top_right",
  config: {
    "header": "Flight Deals",
    "width": "450px",
    "apiKey": "YOUR_API_KEY",
    "departureAirports": [
      "MAN",
      "EMA",
      "LBA"
    ],
    "airportSearchMode": "combined",
    "destinationRegion": "anywhere",
    "destinationAirports": [],
    "includedCountries": [],
    "excludedDestinations": [],
    "excludedCountries": [],
    "tripType": "return",
    "directFlightsOnly": true,
    "maxFlightMinutes": 0,
    "adults": 1,
    "currency": "GBP",
    "maxPrice": 100,
    "searchDaysAhead": 90,
    "departureDateFrom": "",
    "departureDateTo": "",
    "returnDateTo": "",
    "departureWeekdays": [],
    "returnWeekdays": [],
    "specificDates": [],
    "maxDateQueries": 12,
    "minTripDays": 2,
    "maxTripDays": 4,
    "weekendOnly": false,
    "maxResults": 30,
    "resultsPerPage": 5,
    "sortBy": "price",
    "uniqueDestinations": true,
    "showCountryFlags": true,
    "showCountry": false,
    "showDepartureAirport": true,
    "showArrivalAirport": false,
    "showAirline": true,
    "showFlightDuration": false,
    "showNewDeals": true,
    "showPriceChanges": true,
    "showDiscount": false,
    "showUpdateTime": true,
    "showSlideCounter": true,
    "showSearchSummary": true,
    "showFooter": true,
    "showDisclaimer": true,
    "showApiUsage": true,
    "showQrCode": true,
    "qrSize": 160,
    "useColour": true,
    "priceThresholds": [
      50,
      75
    ],
    "locale": "en-GB",
    "updateInterval": 21600000,
    "rotationInterval": 30000,
    "monthlyApiLimit": 250,
    "cacheMaxAge": 172800000,
    "requestTimeout": 25000,
    "demoMode": false,
    "debug": false,
    "qrRotationInterval": 12000
  }
}
```

### Search a specific month, Thursday to Sunday

For example, a three-night return trip in March 2027, with both dates within the month:

```js
{
  module: "MMM-FlightDeals",
  position: "top_right",
  config: {
    apiKey: "YOUR_API_KEY",
    departureAirports: ["MAN", "EMA", "LBA"],
    tripType: "return",
    maxPrice: 100,
    currency: "GBP",
    departureDateFrom: "2027-03-01",
    departureDateTo: "2027-03-31",
    returnDateTo: "2027-03-31",
    departureWeekdays: ["Thursday"],
    returnWeekdays: ["Sunday"],
    minTripDays: 3,
    maxTripDays: 3,
    updateInterval: 86400000,
    showQrCode: false
  }
}
```

This example makes separate exact searches for 4–7, 11–14, 18–21 and 25–28 March. The API receives each permitted date pair with all departure airports in the same request, rather than finding general cheap dates and discarding the wrong weekdays. The one-day refresh uses four attempts per day, or 124 attempts over 31 days if all four dates remain in the future. As a departure passes it drops out of the search. Other airfare filters remain active.

### Search a set of specific dates

If you already know which weekends work for everyone, provide the exact outbound and return dates in `specificDates`. Use this instead of a month or weekday search:

```js
{
  module: "MMM-FlightDeals",
  position: "top_right",
  config: {
    apiKey: "YOUR_API_KEY",
    departureAirports: ["MAN", "EMA", "LBA"],
    tripType: "return",
    maxPrice: 100,
    currency: "GBP",
    specificDates: [
      { departureDate: "2027-03-04", returnDate: "2027-03-07" },
      { departureDate: "2027-03-18", returnDate: "2027-03-21" },
      { departureDate: "2027-04-15", returnDate: "2027-04-18" }
    ],
    updateInterval: 86400000,
    showQrCode: false
  }
}
```

An explicit list takes priority over all rolling date, fixed range, weekday and trip length settings. Use dates in YYYY-MM-DD format; each return stay must last 1–30 nights. Duplicate pairs are removed and past departure dates are ignored. For `tripType: "one-way"`, use e.g. `[{ departureDate: "2027-03-04" }]` without a return date.

By default, the module retains only the cheapest matching itinerary per destination. Set `uniqueDestinations: false` to see alternative dates for the same city (subject to `maxResults`).

**API allowance:** Each explicit pair or generated weekday combination uses one request per refresh. The `maxDateQueries` guard defaults to 12 and rejects too many combinations before making a request. Keep the date window narrow, and set a refresh interval appropriate for your search count and account allowance (for example 24 hours for 4–5 pairs). The existing persistent 31-day limit continues to protect the allowance. A provider search still returns a curated selection of deals, not guaranteed complete flight inventory.

### Apply your changes

Save `config.js` and restart MagicMirror². If you use PM2 and the process is named `MagicMirror`, run:

```shell
pm2 restart MagicMirror
```

## Configuration Options

Set `position` and the optional top-level `header` alongside `module`. Put the other options inside `config`.

| Option | Default | Description |
| --- | --- | --- |
| `position` | Required | MagicMirror region, for example `"top_right"`. |
| `header` (top level) | Optional | Overrides `config.header`. |
| `header` | `"Flight Deals"` | Fallback heading when no top-level MagicMirror header is set. |
| `width` | `"450px"` | Display width, for example "450px" or a number of pixels. |
| `apiKey` | `""` | SerpApi account key. Leave empty to use the server environment variable SERPAPI_API_KEY. |
| `departureAirports` | `["MAN", "EMA", "LBA"]` | Three-letter IATA airport codes; up to 5 combined or 20 in separate modes. |
| `airportSearchMode` | `"combined"` | Combined, individual or rotating airport searches. |
| `destinationRegion` | `"anywhere"` | Local country-based region filter: anywhere, europe, asia, africa, north america, south america, oceania, antarctica. |
| `destinationAirports` | `[]` | Optional allowed arrival IATA codes; an empty list allows any destination airport. |
| `includedCountries` | `[]` | Optional list of English country names or ISO alpha-2 country codes to allow. |
| `excludedDestinations` | `[]` | Destination city names, IATA airport codes or Google destination IDs to exclude; case-insensitive. |
| `excludedCountries` | `[]` | List of English country names or ISO alpha-2 codes to exclude. |
| `tripType` | `"return"` | "return" or "one-way". Return prices include both flights as quoted by the provider. |
| `directFlightsOnly` | `true` | Only allow deals whose provider stop count is zero. |
| `maxFlightMinutes` | `0` | Maximum provider-reported flight duration in minutes; 0 disables this filter. |
| `adults` | `1` | Number of adult passengers requested, 1–9. Search for one adult to compare per-person return fares. |
| `currency` | `"GBP"` | Three-letter currency code, such as GBP, EUR or USD. |
| `maxPrice` | `100` | Maximum provider-quoted flight fare in the selected currency, including the return leg for return searches. |
| `searchDaysAhead` | `90` | Rolling departure window in days from today; starts tomorrow unless departureDateFrom is set. 1–330. |
| `departureDateFrom` | `""` | Optional fixed earliest departure date, YYYY-MM-DD. Past start dates are clamped to today. |
| `departureDateTo` | `""` | Optional fixed latest departure date, YYYY-MM-DD. Overrides the rolling end of the window. |
| `returnDateTo` | `""` | Optional latest return date, YYYY-MM-DD. Applies to rolling/fixed/weekday dates, not explicit date pairs. |
| `departureWeekdays` | `[]` | Allowed full weekday names, e.g. `["Thursday"]`. Empty allows any day. |
| `returnWeekdays` | `[]` | Allowed full weekday names, e.g. `["Sunday"]`. Empty allows any day. Ignored for one-way trips. |
| `specificDates` | `[]` | Up to 30 explicit objects with departureDate and returnDate (omit returnDate for one-way). Nonempty overrides other date preferences. |
| `maxDateQueries` | `12` | Maximum exact date combinations per refresh (1–30); an over-limit query plan is rejected before API calls. |
| `minTripDays` | `2` | Minimum return date minus departure date (nights); 1–30; ignored for one-way. |
| `maxTripDays` | `4` | Maximum return date minus departure date (nights); 1–30; ignored for one-way. |
| `weekendOnly` | `false` | Return: depart Fri/Sat, return Sun/Mon, at most three nights. One-way: Fri/Sat/Sun departure. Overridden by explicit weekday lists or specificDates. |
| `maxResults` | `30` | Maximum number of displayed results, 1–100. |
| `resultsPerPage` | `5` | Number of deals displayed on each slide, 1–20. |
| `sortBy` | `"price"` | price, date, destination, duration or discount. Discount sorts largest first; others ascending. |
| `uniqueDestinations` | `true` | Keep the cheapest matching deal per destination city before sorting. |
| `showCountryFlags` | `true` | Display a bundled PNG country flag beside each destination when known. |
| `showCountry` | `false` | Show the destination country below its city name. |
| `showDepartureAirport` | `true` | Show the outbound departure IATA code in the From column, independent of QR mode. |
| `showArrivalAirport` | `false` | Show the outbound arrival IATA code beneath the full destination city name. |
| `showAirline` | `true` | Display the provider-reported airline in smaller brackets alongside the destination city. |
| `showFlightDuration` | `false` | Show reported flight duration and number of stops below the travel dates. |
| `showNewDeals` | `true` | Mark cities not present in the preceding successful search as new (does not mark the first search). |
| `showPriceChanges` | `true` | Display the increase or decrease for an identical route, dates and airline versus the previous successful search. |
| `showDiscount` | `false` | Show the provider-reported discount compared with its average fare, where supplied. |
| `showUpdateTime` | `true` | Display the last successful search time in brackets after the title (local mirror time). |
| `showSlideCounter` | `true` | Show the current page and total pages on the right of the heading when more than one page exists. |
| `showSearchSummary` | `true` | Show the compact two-line search summary above results (extra details only for constrained dates). |
| `showFooter` | `true` | Show compact status (deal count, next update, API usage) and booking reminder. |
| `showDisclaimer` | `true` | Show the indicative fares and booking reminder beneath the status line. Set to `false` to hide it independently. Demo mode keeps its main warning banner. |
| `showApiUsage` | `true` | Show local API attempts and allowance in the footer. |
| `showQrCode` | `true` | Generate a QR code for the highlighted result, linking to Google Flights, and cycle through each visible result. |
| `qrSize` | `160` | Target minimum QR size in pixels, 120–300. Long URLs may need a larger matrix for readability. |
| `useColour` | `true` | Use green/amber/orange price thresholds and coloured price changes. |
| `priceThresholds` | `[50, 75]` | Two ascending amounts in the configured currency: up to the first is green, up to the second is amber, above the second is orange. |
| `locale` | `"en-GB"` | Locale for currency and date formatting, e.g. en-GB. |
| `updateInterval` | `21600000` | Minimum time between searches in milliseconds, 3,600,000–604,800,000 (6 hours by default). |
| `rotationInterval` | `30000` | Minimum time a results page stays visible in milliseconds, 5,000–3,600,000. QR mode extends this to show every deal. |
| `monthlyApiLimit` | `250` | Maximum local reserved request attempts per API key in a rolling 31-day period (1–100,000). |
| `cacheMaxAge` | `172800000` | Maximum age of cached results shown after a request failure, 3,600,000–604,800,000 milliseconds (48 hours by default). |
| `requestTimeout` | `25000` | Maximum time allowed for each API request in milliseconds, 5,000–120,000. |
| `demoMode` | `false` | Use clearly labelled illustrative results without needing a key or making API requests. |
| `debug` | `false` | Log sanitised error messages from the helper (never logs the API key or raw request URL). |
| `qrRotationInterval` | `12000` | Minimum time each individual QR code stays visible in milliseconds, 5,000–120,000; 12 seconds by default. |

Dates represent the departure window; the return date may be later than its end unless `returnDateTo` is specified. The trip length is the difference between the two calendar dates (nights). Flexible searches use the provider's trip-length filter and verify returned dates locally. Explicit weekday lists and date pairs use exact searches. If a supplied return deadline is earlier than the normal departure window, the module shortens that window accordingly. Weekday filters take priority over `weekendOnly`; explicit date pairs take priority over both. In a one-way search, return date filters are ignored.

Price limits refer to the selected currency and the price quoted by Google Flights for the requested search, not baggage, hotels, transfers or spending money. With one adult this is the per-person flight fare, including both legs for a return flight. With multiple adults the module displays the provider's quoted amount without assuming or calculating a per-person or group total: check the selected party size and final total in Google Flights before booking.

The From column always identifies the outbound departure airport when enabled; the arrival airport code is hidden in the table by default and can be restored with `showArrivalAirport: true`. The airline is displayed in smaller brackets alongside the full city name by default. You can search the route and travel dates directly on the airline website, even with QR disabled. Check which arrival airport and return carrier are included in the quoted itinerary before booking. Round trips are assumed to reverse the outbound route, including returning to the same origin airport. The deals endpoint does not expose both legs' airport details, so confirm the actual return airport in Google Flights.

The provider supplies a curated list of deals, not an exhaustive inventory of every flight or airport. Region/country/exclusion and legacy weekend filters are applied locally, so narrow filters can reduce the list substantially. Unknown countries are not included in a selected region. Some transcontinental countries are included in more than one region.

Set `showDisclaimer: false` to hide the booking reminder while keeping the status line visible. Set `showFooter: false` to hide the entire footer.

### Booking from a read-only mirror

A shaded row marks the deal associated with the QR code. Point your phone camera at the code and open the Google Flights link. The link is supplied by the provider (only validated Google Flights URLs are used). Check the live itinerary, current fare, baggage rules and seat availability, then follow Google Flights to the airline or booking partner. It is not a guaranteed reservation or price.

With QR codes enabled, each visible deal receives its own turn. The default page of five results takes at least 60 seconds so each code is shown for at least twelve seconds. If no direct link is supplied, the panel shows the airport codes, dates and airline so you can search manually. Demo QR codes open the Google Flights home page rather than a fictional fare.

### Airport search modes

- `combined` (default): one request per date combination for all airports (maximum five).
- `individual`: one request per airport per date combination (maximum 20 airports); results merged after a successful batch.
- `rotating`: one airport per refresh, in configured order, with separate cached results for each airport. Successful empty results replace that airport’s previous deals. Failed searches retain existing results and retry the same airport at the next refresh. Airport caches expire individually after `cacheMaxAge`.

For five airports and a flexible date range, a six-hour refresh uses up to 124 attempts in 31 days in rotating or combined mode, versus 620 in individual mode. Use a daily refresh for individual mode (155 attempts). Exact date combinations multiply these counts. The existing local quota guard applies to the entire batch. For rotating mode, set `cacheMaxAge` at least as long as a full rotation (airport count × updateInterval), up to seven days; otherwise older airport results expire before the next visit. Results accumulate over the first rotation, not instantly. `uniqueDestinations: false` allows multiple deals to the same city. The provider may still limit its selection.

## Data Sources

Flight deals are retrieved via the [SerpApi Google Flights Deals API](https://serpapi.com/google-flights-deals-api) (`google_flights_deals`). It supports multiple origins, flexible outbound dates and custom trip lengths. This is a third-party API, not an official Google developer API.

At the time of development, [SerpApi's free plan](https://serpapi.com/pricing) advertises 250 successful searches per month. A typical flexible refresh uses one request. A single fixed outbound date with a return length range, a weekday-specific date range, or a set of specific dates requires one request for each exact date combination. At the default six-hour interval, a normal flexible search requests approximately 120–124 searches per 30–31 days.

### Planning your free API allowance

The advertised free allowance is **250 successful searches per month**; check the [current pricing and allowance](https://serpapi.com/pricing) before enabling live searches. The following estimates assume continuous operation for 31 days and one flexible date query per refresh, with no additional manual searches.

| Refresh interval | `updateInterval` (ms) | Combined or rotating | Individual (5 airports) |
| --- | ---: | ---: | ---: |
| 24 hours | 86400000 | 31 | 155 |
| 12 hours | 43200000 | 62 | 310 |
| 6 hours (default) | 21600000 | 124 | 620 |
| 4 hours | 14400000 | 186 | 930 |
| 3 hours | 10800000 | 248 | 1240 |
| 1 hour | 3600000 | 744 | 3720 |

For exact-date searches, multiply the figures by the number of date combinations. For example, four Thursday–Sunday date pairs searched daily in combined mode require up to 124 attempts per 31 days. In individual mode with five airports, the same search could require 620 attempts. Rotating mode searches one airport per refresh, so a full rotation takes the number of airports multiplied by the refresh interval. The figures above are potential attempts before the local cap stops further requests.

For most users, a six-hour refresh in combined or rotating mode is a sensible starting point. Use a longer interval for multiple exact dates or individual airport searches. Leave headroom for other uses of your API key and keep `monthlyApiLimit` at or below your available allowance.

The local cap conservatively counts all **reserved request attempts**, even those that may fail or be served from the provider cache, over a rolling 31-day window. This local safety counter is not your account balance and cannot see searches made by other modules, applications or devices. If you share an account, set a smaller allowance and check your SerpApi dashboard. A service-side 429 pauses until the next regular refresh; the module does not immediately retry failed requests.

Private cache and quota state are stored under `.flightdeals-cache/state.json`; that folder is ignored by Git. The actual API key is never stored in this file. Keep the cache directory when upgrading to retain usage history and price comparisons. Deleting it resets the local safety counter, not the account usage.

## Notifications

This module does not send or receive public MagicMirror² notifications, other than listening for the standard `DOM_OBJECTS_CREATED` lifecycle notification.

Internal socket messages are `FLIGHTDEALS_REQUEST` and `FLIGHTDEALS_RESULT`. These are used between the module and its node helper only.

## Updating

Back up any local changes to the module before updating. Preserve the private `.flightdeals-cache` directory.

### Using Git

```shell
cd ~/MagicMirror/modules/MMM-FlightDeals
git pull
```

### Using a ZIP file

Move the existing folder outside `~/MagicMirror/modules` as a backup, extract the new ZIP and copy the existing `.flightdeals-cache` directory into the new module folder to retain its local usage history.

Check the [changelog](CHANGELOG.md) for configuration changes, then restart MagicMirror².

## Troubleshooting

| Problem | What to check |
| --- | --- |
| The module does not appear | Check the folder, main file and module entry name, including capitalisation. Set a valid position. |
| MagicMirror² stops loading | Check brackets and commas in your `config.js`. |
| Add a SerpApi API key | Set `apiKey` or the server environment variable, or enable demo mode. |
| No deals match | Try a wider departure window, higher budget, another departure airport, fewer filters or a longer stay. The feed is not an exhaustive search. |
| QR code missing | The provider may not have supplied a valid Google Flights link. Search the displayed route and dates manually. |
| API limit reached | Check your SerpApi dashboard. The local rolling counter also limits attempts; wait for older attempts to leave the window. |
| Local cache or API counter unreadable | Check file permissions and disk space. Back up the file before attempting repair. Do not reset the request counter without checking your actual account usage. |
| Country flags missing | Check that the bundled `flags` folder was copied with the new version, and `showCountryFlags` is true. No emoji font is required. |
| Too many date searches | Narrow the departure window, provide fewer explicit date pairs, or raise `maxDateQueries` and increase `updateInterval` to stay within your allowance. |
| Cached fares are shown | A search failed or an allowance was reached. They remain visible up to `cacheMaxAge` and are not verified current prices. |

If the problem persists, [open an issue](https://github.com/TouaregWarrior/MMM-FlightDeals/issues) with your MagicMirror² and Node.js versions, module version, steps to reproduce and any relevant sanitised logs. Remove your API key and personal details first.

## Development

From the module folder:

```shell
npm test
```

The built-in Node.js tests exercise API query construction, filtering, deduplication, price comparisons, local QR encoding, quota persistence, concurrent requests, cached fallbacks, errors and demo mode using mocked API responses. They do not consume SerpApi credits. Test the live provider with your own key and confirm an actual result with Google Flights before relying on prices.

The original module structure is based on Dennis Rosenbaum's MMM-Template. Local QR encoding bundles the QRCode for JavaScript library by Kazuhiko Arase, adapted for Node.js by qrcode-terminal; see [third-party notices](vendor/NOTICE.md). Country flag PNGs are rasterized from Noto Color Emoji artwork; see [flag attribution and licences](flags/NOTICE.md).

## Support

If you find this module useful, please consider buying me a coffee to support its continued development.

All my MagicMirror modules are developed and maintained in my spare time.

[![Buy Me a Coffee](https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png)](https://buymeacoffee.com/touaregwarrior)

## License

The module is released under the [MIT License](LICENSE). See the [vendored QR library notices](vendor/NOTICE.md) and [flag artwork notices](flags/NOTICE.md) for third-party licence information.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the changes in each release.
