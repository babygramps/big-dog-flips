# East Bay neighborhood lookup

The tables contain general street ranges, never individual RentCast listings.
Each key combines city and normalized street. Rows are inclusive low and high
street numbers, Census parity (E, O or both), and the label.

For streets.json, match the midpoint of each side of the 2025 Census TIGER/Line
[ADDRFEAT](https://www2.census.gov/geo/tiger/TIGER2025/ADDRFEAT/) lines for
06001 and 06013, offset about 15 m from the centerline, against city polygons
in WGS84. Merge consecutive same-name, same-parity ranges. These are estimates,
especially near boundaries. City map sources used in December 2026 include

- [Oakland](https://gisapps1.mapoakland.com/oakgis/rest/services/Prod/CityServices/MapServer/21)
- [Berkeley](https://services1.arcgis.com/IYiCpZoSIq9lAxi8/arcgis/rest/services/Neighborhoods/FeatureServer/8)
- [Richmond](https://services6.arcgis.com/il6vO1TutlF580Ku/arcgis/rest/services/Neighborhood/FeatureServer/104)
- [Hayward](https://services3.arcgis.com/VRO5V8PH7DzSE6AU/arcgis/rest/services/City_Council_Adopted_Neighborhoods/FeatureServer/0)
- [San Leandro](https://services.arcgis.com/nFaSPZoTjS78xXjw/arcgis/rest/services/Neighborhoods/FeatureServer/0)

The separate [nearby.json](nearby.json) database is © OpenStreetMap contributors
via Overture Maps divisions 2026-11-18.0, available under the
[Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
It pairs Census segments in Alameda, Albany, Concord and Walnut Creek ZIP codes
with the nearest same-city neighborhood or macrohood point within 850 m.
These labels always start with “Near”.

## Aerial image locations

When RentCast coordinates are unavailable, location.js estimates a point on the
street using ZIP code, normalized street, house number, and parity. This is an
approximation for browsing, not a parcel location. Ambiguous matches are omitted.

To regenerate blocks.json.gz, place the Census TIGER/Line 2025 ADDRFEAT zip
archives for counties 06001 and 06013 in a clean directory and run
build-blocks.py there with Python 3 and pyshp installed. Copy the resulting
gzip file here. It stores street numbers and endpoints from public Census
records. No RentCast feed export or API key is needed.
