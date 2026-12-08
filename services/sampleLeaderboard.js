const Challenge = require('../models/Challenge');
const Participation = require('../models/Participation');
const templates = require('../config/challengeTemplates');
const fixture = require('../data/leaderboard-demo.json');

function addDays(date, days) {
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

exports.showSampleLeaderboard = async function showSampleLeaderboard() {
  if (process.env.NODE_ENV !== 'production') return false;
  const groupIds = await Challenge.distinct('_id', {
    templateKey: { $in: templates.map(template => template.key) },
    demoSeed: { $exists: false }
  });
  return !await Participation.exists({ challenge: { $in: groupIds } });
};

exports.sampleLeaderboard = function sampleLeaderboard(today, selected = '') {
  const groups = new Map();
  const memberships = [];
  const checkIns = [];

  for (const group of fixture.groups) {
    if (selected && selected !== group.template) continue;
    const template = templates.find(item => item.key === group.template);
    const startDate = addDays(today, group.startOffsetDays);
    groups.set(group.key, {
      ...template, _id: group.key, templateKey: template.key, demoSeed: fixture.dataset,
      sampleUrl: '/leaderboard/sample/' + group.key,
      startDate, endDate: addDays(startDate, template.duration - 1),
      dailyKpis: template.dailyKpis.map(kpi => ({ ...kpi, _id: kpi.label }))
    });
  }

  for (const { username, memberships: fixtureMemberships } of fixture.users) {
    const user = { _id: username, username, demoSeed: fixture.dataset };
    for (const membership of fixtureMemberships) {
      const group = groups.get(membership.group);
      if (!group) continue;
      const id = username + ':' + group._id;
      memberships.push({
        _id: id, user, challenge: group._id,
        joinedAt: new Date(addDays(group.startDate, membership.joinDay - 1) + 'T12:00:00Z')
      });
      for (const checkIn of membership.checkIns) {
        checkIns.push({
          participation: id, date: addDays(group.startDate, checkIn.day - 1),
          results: group.dailyKpis.map(kpi => ({ kpiId: kpi._id, actual: checkIn.results[kpi.label] }))
        });
      }
    }
  }
  return { challenges: [...groups.values()], memberships, checkIns };
};
