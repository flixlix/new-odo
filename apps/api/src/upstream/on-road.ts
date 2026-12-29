import { createHash } from 'node:crypto';

/**
 * How BRouter finds ways for a road bike that stays on the road. Its own profiles for fast bikes think
 * little of the difference, so this one, made after `fastbike.brf`, makes cycle paths dear. A road where
 * the path beside it is compulsory (`bicycle=use_sidepath`) stays far dearer than that path.
 */
const WAYS = `---context:way
assign signed = or route_bicycle_icn=yes or route_bicycle_ncn=yes or route_bicycle_rcn=yes route_bicycle_lcn=yes
assign nodeaccessgranted = or signed lcn=yes
assign paved = or surface=paved|asphalt|concrete|paving_stones|sett smoothness=excellent|good
assign rough = not or paved or ( and surface= smoothness= ) or surface=fine_gravel and surface=cobblestone smoothness=intermediate
assign turncost = if junction=roundabout then 0 else 90
assign initialclassifier = if route=ferry then 1 else 0
assign initialcost = if route=ferry then 10000 else 0
assign defaultaccess =
  if access= then ( if motorroad=yes then false else if highway=motorway|motorway_link then false else true )
  else if access=private|no then false
  else true
assign bikeaccess =
  if bicycle= then ( if bicycle_road=yes then true else if vehicle= then ( if highway=footway then false else defaultaccess ) else not vehicle=private|no )
  else not bicycle=private|no|dismount|use_sidepath
assign footaccess =
  if bicycle=dismount then true
  else if foot= then defaultaccess
  else not foot=private|no|use_sidepath
assign accesspenalty =
  if bikeaccess then 0
  else if bicycle=use_sidepath then 25
  else if footaccess then 5
  else if signed then 15
  else 10000
assign wrongway =
  if reversedirection=yes then ( if oneway:bicycle=yes then true else if oneway= then junction=roundabout else oneway=yes|true|1 )
  else oneway=-1
assign onewaypenalty =
  if not wrongway then 0
  else if oneway:bicycle=no then 0
  else if cycleway=opposite|opposite_lane|opposite_track then 0
  else if cycleway:left=opposite_lane|opposite_track then 0
  else if not footaccess then 100
  else if junction=roundabout|circular then 60
  else if highway=primary|primary_link then 50
  else if highway=secondary|secondary_link then 30
  else if highway=tertiary|tertiary_link then 20
  else 6
assign trafficpenalty = multiply traffic
  if estimated_traffic_class=3 then 0.3
  else if estimated_traffic_class=4 then 0.6
  else if estimated_traffic_class=5 then 0.9
  else if estimated_traffic_class=6|7 then 1.5
  else 0
assign small = highway=residential|living_street|service
assign bikesonly = or highway=cycleway and highway=path|footway bicycle=designated
assign costfactor
  min 9999
  add max onewaypenalty accesspenalty
  add trafficpenalty
  if route=ferry then ( if allow_ferries then 5.67 else 10000 )
  else if highway= then 10000
  else if highway=proposed|abandoned|construction then 10000
  else if highway=motorway|motorway_link then 10000
  else if highway=trunk|trunk_link then 10
  else if highway=primary|primary_link then 1.2
  else if highway=secondary|secondary_link then 1.1
  else if highway=tertiary|tertiary_link then 1.0
  else if highway=unclassified then ( if rough then 10 else 1.05 )
  else if highway=pedestrian then 5
  else if highway=steps then 120
  else if highway=bridleway then 5
  else if bikesonly then ( if rough then 6 else 2.5 )
  else if small then ( if rough then 10 else 1.2 )
  else if bicycle_road=yes then ( if rough then 3 else 1.2 )
  else if tracktype=grade1 then ( if rough then 3 else 1.2 )
  else if tracktype=grade2 then ( if rough then 10 else 3 )
  else if tracktype=grade3 then 10
  else if tracktype=grade4|grade5 then 25
  else if paved then 2
  else if rough then 15
  else 5
assign priorityclassifier =
  if highway=motorway|motorway_link then 30
  else if highway=trunk|trunk_link then 28
  else if highway=primary|primary_link then 26
  else if highway=secondary|secondary_link then 24
  else if highway=tertiary|tertiary_link then 22
  else if highway=unclassified then 20
  else if small then 6
  else if bikesonly then 6
  else if tracktype=grade1 then 6
  else if highway=steps|pedestrian then 2
  else 4
assign isbadoneway = not equal onewaypenalty 0
assign isgoodoneway = if reversedirection=yes then oneway=-1 else if oneway= then junction=roundabout else oneway=yes|true|1
assign isroundabout = junction=roundabout
assign islinktype = highway=motorway_link|trunk_link|primary_link|secondary_link|tertiary_link
assign isgoodforcars = if greater priorityclassifier 6 then true else if small then true else false
assign classifiermask
  add isbadoneway
  add multiply isgoodoneway 2
  add multiply isroundabout 4
  add multiply islinktype 8
  multiply isgoodforcars 16
---context:node
assign defaultaccess = if access=private|no then false else true
assign bikeaccess =
  if nodeaccessgranted=yes then true
  else if bicycle= then ( if vehicle= then defaultaccess else not vehicle=private|no )
  else not bicycle=private|no|dismount
assign footaccess =
  if bicycle=dismount then true
  else if foot= then defaultaccess
  else not foot=private|no
assign initialcost =
  if bikeaccess then ( if highway=traffic_signals then 20 else 0 )
  else if footaccess then 300
  else 1000000
`;

/** `traffic` is how much cars matter, from 0 to 1. */
const profile = (traffic: number): string => `---context:global
assign validForBikes = true
assign allow_ferries = false
assign traffic = ${traffic}
assign downhillcost = 60
assign downhillcutoff = 1.5
assign uphillcost = 0
assign uphillcutoff = 1.5
assign totalMass = 90
assign maxSpeed = 45
assign S_C_x = 0.225
assign C_r = 0.01
assign bikerPower = 100
assign turnInstructionMode = 1
assign turnInstructionCatchingRange = 40
assign turnInstructionRoundabouts = true
assign considerTurnRestrictions = true
${WAYS}`;

/** A profile that a server only has once it was sent there. */
export type OwnProfile = { readonly name: string; readonly text: string };

/** Named after what is in it, so every server of odo asks for the same one, and a change gets a new name. */
const named = (text: string): OwnProfile => ({
  name: `custom_odo${createHash('sha256').update(text).digest('hex').slice(0, 16)}`,
  text,
});

const CALM = named(profile(0.5));
const DIRECT = named(profile(0.1));

export const onRoadProfile = (quiet: boolean): OwnProfile => (quiet ? CALM : DIRECT);
