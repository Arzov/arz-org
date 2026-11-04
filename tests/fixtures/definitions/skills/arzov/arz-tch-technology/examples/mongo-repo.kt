// infra/user/mongo/UserMongoRepository.kt
class UserMongoRepository(private val db: MongoDatabase) : UserRepository {
    private val col = db.getCollection<User>("users")

    override suspend fun save(user: User): User {
        col.insertOne(user)
        return user
    }

    override suspend fun findByEmail(email: String): User? =
        col.findOne(User::email eq email)

    override suspend fun findById(id: ObjectId): User? =
        col.findOne(User::id eq id)
}

// core/user/port/UserRepository.kt (Port)
interface UserRepository {
    suspend fun save(user: User): User
    suspend fun findByEmail(email: String): User?
    suspend fun findById(id: ObjectId): User?
}
