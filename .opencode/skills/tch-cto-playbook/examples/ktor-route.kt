// ui/user/web/AuthRoutes.kt — `user` entity exposes both /auth/* (public) and /user/* (authenticated)
fun Route.loginRoutes(loginUseCase: LoginUseCase) {
    route("auth") {
        post("login") {
            val request = call.receive<LoginRequest>()
            try {
                val result = loginUseCase.login(request.email, request.password)
                call.respond(HttpStatusCode.OK, result)
            } catch (e: InvalidCredentialsException) {
                call.respond(HttpStatusCode.Unauthorized, ErrorResponse("Invalid credentials"))
            } catch (e: Exception) {
                call.respond(HttpStatusCode.InternalServerError, ErrorResponse("Internal error"))
            }
        }
        authenticate("auth-jwt") {
            get("profile") {
                val principal = call.principal<JWTPrincipal>()
                call.respond(profileUseCase.get(principal?.userId))
            }
        }
    }
}
