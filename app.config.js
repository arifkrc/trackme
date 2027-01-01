const appJson = require('./app.json');

module.exports = () => {
  const base = appJson.expo;
  const isGhPages = process.env.GH_PAGES === '1';

  if (!isGhPages) {
    return { expo: base };
  }

  return {
    expo: {
      ...base,
      experiments: {
        ...(base.experiments ?? {}),
        baseUrl: '/trackme',
      },
    },
  };
};
