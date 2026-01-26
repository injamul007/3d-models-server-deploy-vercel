const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();
const app = express();
const port = process.env.PORT || 3000;

//? firebase admin SDK require
const admin = require("firebase-admin");
const serviceAccount = require("./model-server-service-key.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});


//? Middlewares
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USERNAME}:${process.env.BD_PASSWORD}@cluster0.vc0smjx.mongodb.net/?appName=Cluster0`;

//? verifyFirebaseToken in middleware
const verifyTokenInMiddleware = async (req,res,next) => {
  const authorization = req.headers.authorization
  if(!authorization) {
    return res.status(401).send({message: 'unauthorized access'})
  }
  const token = authorization.split(' ')[1]
  if(!token) {
    return res.status(401).send({message: 'unauthorized access'})
  }

  try {
    const decode = await admin.auth().verifyIdToken(token)
    // console.log(decode)
    req.token_email = decode.email;
    // console.log(decode.email)
    // console.log(req.token_email)
    next()
  } catch (error) {
    res.status(401).send({message: 'unauthorized access'})
  }

}



const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

app.get('/', (req,res) => {
  res.send('This 3D Model Server is Running')
})


async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    //? create and accessing DB
    const modelDb = client.db("model-db");
    const modelCollection = modelDb.collection("models");
    const downloadCollection = modelDb.collection('downloads')

    //? Model related apis here
    app.get("/models", async(req,res) => {
      // const email = req.query.email;
      // const query = {created_by: email}
      const cursor = modelCollection.find();
      const result = await cursor.toArray();
      res.send(result);
    })

    //? latest 6 model api
    app.get('/latest-models', async(req,res) => {
      const cursor = modelCollection.find().sort({created_at: -1}).limit(6)
      const result = await cursor.toArray();
      res.send(result);
    }) 

    //? single get api
    app.get("/models/:id" ,async(req,res) => {
      const modelId = req.params.id
      const query = {_id: new ObjectId(modelId)}
      const result = await modelCollection.findOne(query)
      res.send(result);
    })

    //? Post method
    app.post("/models", async(req,res) => {
      const newModel = req.body
      const result = await modelCollection.insertOne(newModel)
      res.send(result)
    })

    //? Update method api
    app.put("/models/:id", verifyTokenInMiddleware, async(req,res) => {
      const modelId = req.params.id;
      const newModel = req.body
      const query = {_id: new ObjectId(modelId)}
      const update = {
        $set: newModel
      }
      const options = {}
      const result = await modelCollection.updateOne(query, update, options)
      res.send(result);
    }) 

    //?Delete method api
    app.delete("/models/:id", verifyTokenInMiddleware, async(req,res) => {
      const modelId = req.params.id
      const query = {_id: new ObjectId(modelId)}
      const result = await modelCollection.deleteOne(query)
      res.send(result)
    })

    //? my-models api
    app.get('/my-models', verifyTokenInMiddleware, async(req,res) => {
      const email = req.query.email;
      // console.log(email)
      const query = {}
      if(email) {
        // if(email !== req.token_email) {
        //   // console.log(email)
        //   // console.log(req.token_email)
        //   return res.status(403).send({message: 'Forbidden access'})
        // }
        query.created_by = email
      }
      const cursor = modelCollection.find(query);
      const result = await cursor.toArray();
      res.send(result)
    })

    //? my-download api

    app.post("/my-downloads/:id", async(req,res) => {
      const myDownload = req.body
      const modelId = req.params.id
      // console.log(modelId)
      const result = await downloadCollection.insertOne(myDownload)

      const filter = {_id: new ObjectId(modelId)}
      const update = {
        $inc: {
          downloads: 1
        }
      }
      const downloadCount = await modelCollection.updateOne(filter, update)
      res.send({result, downloadCount});
    })

    app.get("/my-downloads", verifyTokenInMiddleware, async(req,res) => {
      const email = req.query.email
      const query = {}
      if(email) {
        query.downloaded_by = email
      }
      const cursor = downloadCollection.find(query)
      const result = await cursor.toArray();
      res.send(result)
    })

    //? search api
    app.get('/search', async(req,res)=> {
      const search_text = req.query.search
      const result = await modelCollection.find({name: {$regex: search_text, $options: "i"}}).toArray()
      res.send(result)
    })

    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // await client.close();
  }
}
run().catch(console.dir);


app.listen(port, ()=> {
  console.log(`This 3D Model Server is Running on Port: ${port}`)
})