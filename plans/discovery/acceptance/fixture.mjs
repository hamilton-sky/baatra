export const cities = [
  {id:'bnei-brak', name:'בני ברק', latitude:32.083, longitude:34.834},
  {id:'jerusalem', name:'ירושלים', latitude:31.778, longitude:35.235},
  {id:'modiin', name:'מודיעין', latitude:31.898, longitude:35.010},
];

const records = [
  ['atlas-bakery','מאפיית Atlas',0,'food','מרכז','approved'],
  ['button-studio','סטודיו כפתור',0,'fashion','מערב','approved',40],
  ['atlas-jerusalem','מאפיית Atlas ירושלים',1,'food','מרכז','approved',90],
  ['atlas-pending','מאפיית Atlas בהמתנה',0,'food','מרכז','pending',60],
  ['atlas-rejected','מאפיית Atlas נדחתה',0,'food','מרכז','rejected',60],
  ['noon-deli','מעדניית צהריים',0,'food','מזרח','approved',40],
  ['modiin-bakery','מאפיית מודיעין',2,'food','מרכז','approved'],
];

export function snapshot(added = false) {
  return {
    cities: structuredClone(added ? cities : cities.slice(0,2)),
    listings: records.slice(0, added ? 7 : 6).map(
      ([id,name,city,category,neighborhood,approval,offset], index) => ({
        id,name,city:cities[city].id,category,neighborhood,approval,
        phone:'+1555010010'+(index+1),illustration:category,
        hours:Object.fromEntries([1,2,3,4,5].map(day => [
          day, {opens:'08:00', closes:id === 'noon-deli' && day === 5 ? '13:00' : '22:00'},
        ])),
        ...(offset === undefined ? {} : {fridayOffsetMinutes:offset}),
      }),
    ),
  };
}
