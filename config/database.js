// Open the MongoDB connection that the application and session store share.
const mongoose = require('mongoose');

// Connect once during startup, before Express starts accepting requests.
function connectDB() {
  if (!process.env.MONGO_URI) {
    throw new Error('Set MONGO_URI in the root .env file.');
  }

  // Use the database named in MONGO_URI. Local testing uses its own database.
  return mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
}

module.exports = connectDB;
