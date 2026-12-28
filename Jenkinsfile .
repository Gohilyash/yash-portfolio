pipeline {
  agent any

  triggers { pollSCM('H/5 * * * *') }

  environment {
    DOMAIN = '34-93-52-65.sslip.io'
    // compose.yaml needs a value here, but Grafana is not running yet
    GRAFANA_PASSWORD = 'not-used-yet'
  }

  stages {
    stage('Test') {
      steps {
        sh 'docker run --rm --volumes-from jenkins -u 1000:1000 -e HOME=/tmp -w "$WORKSPACE" node:24-slim sh -c "npm ci && npm test"'
      }
    }
    stage('Build') {
      steps { sh 'docker compose build app' }
    }
    stage('Deploy') {
      steps { sh 'docker compose up -d --wait app' }
    }
  }
}
