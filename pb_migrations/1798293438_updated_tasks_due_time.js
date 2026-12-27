/// <reference path="../pb_data/types.d.ts" />
// Adds an optional due time ("HH:MM", 24h) to tasks.
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_1970519189")

  collection.fields.add(new Field({
    "hidden": false,
    "id": "text2847190365",
    "max": 5,
    "min": 0,
    "name": "due_time",
    "pattern": "^([01][0-9]|2[0-3]):[0-5][0-9]$",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_1970519189")
  collection.fields.removeById("text2847190365")
  return app.save(collection)
})
