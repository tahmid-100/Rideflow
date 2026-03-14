require('dotenv').config({ path: require('path').resolve(__dirname, '../.env.example') });
const mongoose = require('mongoose');
require('../src/models/User.js');
require('../src/models/Trip.js');

async function migrate() {
  await mongoose.connect(process.env.MONGODB_URI);
  const Trip = mongoose.model('Trip');
  await Trip.createIndexes();
  console.log('Indexes created');
  await mongoose.disconnect();
}

migrate().catch(console.error);
