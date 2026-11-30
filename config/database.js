// open the MongoDB connection that the application and session store share
const mongoose = require('mongoose');

// connect once during startup, before Express starts accepting requests
function connectDB() {
  if (!process.env.MONGO_URI) {
    throw new Error('Set MONGO_URI in the root .env file.');
  }

  // get the database name from MONGO_URI so local tests can use the dev database
  return mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
}

module.exports = connectDB;
