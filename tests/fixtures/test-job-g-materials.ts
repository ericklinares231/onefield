// Test job G look-alike: the asbestos-containing materials from the pilot
// firm's pre-demolition survey (62 bulk samples, text PDF). Materials, areas,
// percentages and categories are as reported; tenant businesses are replaced
// with "Tenant A" / "Tenant B". No quantities: the survey doesn't give any.
// Categories come from the report's conclusions (joint compound, yellow glue,
// caulking: Category II; black mastic, floor tile: Category I).
// The real report never goes in the repository.

export type GRow = {
  sample: string;
  workArea: "Main Building" | "Mezzanine";
  material: string;
  locations: string;
  asbestosContent: string;
  category: "category_1" | "category_2";
  /** Trace (<1%): below the 1% threshold; the lab recommends TEM. */
  trace?: true;
};

export const TEST_JOB_G_ROWS: GRow[] = [
  { sample: "110326-02", workArea: "Main Building", material: "Joint Compound", locations: "Upper level, side B, wall", asbestosContent: "2% Chrysotile", category: "category_2" },
  { sample: "110326-03", workArea: "Main Building", material: "Joint Compound", locations: "Upper level, side B, wall", asbestosContent: "2% Chrysotile", category: "category_2" },
  { sample: "110326-06", workArea: "Main Building", material: "Joint Compound", locations: "Stairs by Tenant A main entrance, wall", asbestosContent: "2% Chrysotile", category: "category_2" },
  // The report's summary table calls -07 joint compound; its inventory says drywall.
  { sample: "110326-07", workArea: "Main Building", material: "Drywall", locations: "Stairs by Tenant A main entrance, wall", asbestosContent: "2% Chrysotile", category: "category_2" },
  { sample: "110326-08", workArea: "Main Building", material: "Joint Compound", locations: "Stairs by Tenant A main entrance, ceiling", asbestosContent: "2% Chrysotile", category: "category_2" },
  { sample: "110326-13", workArea: "Main Building", material: "Yellow Glue", locations: "Custodian closet, floor", asbestosContent: "2% Chrysotile", category: "category_2" },
  { sample: "110326-15", workArea: "Main Building", material: "Black Mastic", locations: "Hallway / break room, under tan and white striped floor tile", asbestosContent: "2% Chrysotile", category: "category_1" },
  { sample: "110326-16", workArea: "Main Building", material: "Black Mastic", locations: "Copy room, under tan and white striped floor tile", asbestosContent: "2% Chrysotile", category: "category_1" },
  { sample: "110326-22", workArea: "Main Building", material: "Caulking", locations: "Warehouse by the electrical closet, door frame", asbestosContent: "2% Chrysotile", category: "category_2" },
  { sample: "110326-24", workArea: "Main Building", material: "Black Mastic", locations: "Warehouse storage room at stair landing, floor", asbestosContent: "2% Chrysotile", category: "category_1" },
  { sample: "110326-26", workArea: "Mezzanine", material: "Black Mastic", locations: "Electrical room, residual on floor", asbestosContent: "2% Chrysotile", category: "category_1" },
  { sample: "110326-39", workArea: "Main Building", material: "Floor Tile", locations: "Storage room, 2nd layer, dark tan", asbestosContent: "2% Chrysotile", category: "category_1" },
  { sample: "110326-40", workArea: "Main Building", material: "Black Mastic", locations: "Storage room, under 2nd layer floor tile", asbestosContent: "2% Chrysotile", category: "category_1" },
  { sample: "110326-43", workArea: "Main Building", material: "Black Mastic", locations: "Storage room, on wood paneling (wall)", asbestosContent: "3% Chrysotile", category: "category_1" },
  { sample: "110326-46", workArea: "Main Building", material: "Floor Tile", locations: "Tenant B space, beige with white streaks", asbestosContent: "Trace (<1%) Chrysotile", category: "category_1", trace: true },
  { sample: "110326-47", workArea: "Main Building", material: "Black Mastic", locations: "Tenant B space, under beige floor tile", asbestosContent: "4% Chrysotile", category: "category_1" },
  { sample: "110326-51", workArea: "Main Building", material: "Black Mastic", locations: "Tenant B space, under dark tan floor tile", asbestosContent: "2% Chrysotile", category: "category_1" },
  { sample: "110326-54", workArea: "Main Building", material: "Floor Tile", locations: "Hallway", asbestosContent: "Trace (<1%) Chrysotile", category: "category_1", trace: true },
];
