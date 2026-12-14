const mongoose = require('mongoose');

function connectDB() {
  if (!process.env.MONGO_URI) {
    throw new Error('Set MONGO_URI in the root .env file.');
  }

  return mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
}

module.exports = connectDB;
