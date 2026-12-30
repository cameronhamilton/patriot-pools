/* Only these activity and illustration codes may travel with a lobby card. */
globalThis.LobbyCatalog=Object.freeze({
  pageTimer:{
    min:5,max:120,defaultSeconds:12,
    normalize(seconds){
      return Number.isInteger(seconds)&&seconds>=this.min&&seconds<=this.max?seconds:this.defaultSeconds;
    }
  },
  scenes:{classic:'Garden pool',spa:'Raised spa',lap:'Lap pool',falls:'Stone waterfall',terrace:'Sun terrace',none:'No illustration'},
  activities:{
    design:'Design review',permit:'Permitting',layout:'Site layout',dig:'Excavation',steel:'Steel reinforcement',
    pipes:'Plumbing',electric:'Electrical work',utilities:'Utility work',test:'Pressure testing',
    inspection:'Inspection',backfill:'Site backfill',shell:'Pool shell',pad:'Concrete work',
    delivery:'Material delivery',stone:'Stonework',deck:'Deck installation',finish:'Interior finish',
    gate:'Gate layout',fence:'Fence installation',equipment:'Pool equipment',water:'Water treatment',
    startup:'System startup',testing:'System checks',walk:'Pool orientation',handover:'Final handover',
    planning:'Project planning',structure:'Structural work',finishes:'Finishing work',other:'Site work'
  }
});
