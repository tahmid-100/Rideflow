const mongoose = require('mongoose');

const pointSchema = new mongoose.Schema({
  type:        { type: String, default: 'Point' },
  coordinates: [Number],   // [lng, lat]
  address:     String,
});

const tripSchema = new mongoose.Schema({
  rider:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  driver:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  status:   {
    type: String,
    enum: ['PENDING','MATCHED','DRIVER_EN_ROUTE','DRIVER_ARRIVED','IN_PROGRESS','COMPLETED','CANCELLED'],
    default: 'PENDING',
  },
  pickup:   { type: pointSchema, required: true },
  dropoff:  { type: pointSchema, required: true },
  rideType: { type: String, enum: ['standard','xl','premium'], default: 'standard' },
  fare: {
    estimate:   Number,
    final:      Number,
    surge:      { type: Number, default: 1.0 },
    currency:   { type: String, default: 'BDT' },
  },
  distance:     Number,   // km
  duration:     Number,   // seconds
  startTime:    Date,
  endTime:      Date,
  cancelledBy:  String,
  cancelReason: String,
}, { timestamps: true });

tripSchema.index({ pickup: '2dsphere' });
tripSchema.index({ dropoff: '2dsphere' });

module.exports = mongoose.model('Trip', tripSchema);