// ui/shared/web/AppModule.kt — Koin app wiring lives alongside Ktor plugins in ui/shared/web/
val appModule = module {
    // Infrastructure
    single { MongoClient(getProperty("MONGO_URI")).getDatabase(getProperty("MONGO_DB")) }
    single<UserRepository> { UserMongoRepository(get()) }

    // Use Cases
    single { LoginUseCase(get(), get()) }
    factory { ProfileUseCase(get()) }
}

// Application.kt
fun Application.configureKoin() {
    install(Koin) { modules(appModule) }
}

fun Application.configureRouting() {
    val loginUseCase: LoginUseCase by inject()
    routing { loginRoutes(loginUseCase) }
}
